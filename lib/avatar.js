// Avatars. Default = initials or a preset colour/emoji, which are the ONLY thing public surfaces show.
// An uploaded photo is shown to others only when the owner opted in AND the admin approved it (e.g. guardian permission for a minor).
// The photo is decoded, rotated, cropped to 256x256 and re-encoded as WebP, which drops all metadata (EXIF/GPS). SVG and anything
// that is not a real JPEG/PNG/WebP is refused.
export const PRESETS = ["star", "gift", "trophy", "rocket", "heart", "crown", "ball", "music"];
export const MAX_INPUT_BYTES = 600_000; // decoded upload cap
const FORMATS = ["jpeg", "png", "webp"];

// V5.1: a validated owner upload is approved automatically (approved=true) unless the admin has blocked this account's photos (blk).
// Auto-approval never shares anything: "share" (family display) and "tv" (public Event TV display) are separate, explicit owner opt-ins.
// ONE definition of 'waiting for admin approval' used by every admin view and the approve-pending action: a photo the owner shares, that is not approved and not blocked.
export const isPendingAvatar = (prof) => !!(prof && prof.photo && prof.share && !prof.approved && !prof.blk);
export function photoVisibleToOthers(prof) { return !!(prof && prof.photo && prof.share && prof.approved); }
// Public Event TV: initials unless the owner explicitly opted in to TV display. A minor or an unverified age also needs the admin-recorded
// age/guardian clearance (bdGuard); an adult with a known birth year (from the admin's birthday data) needs nothing more. Fails closed.
export function photoOnTv(prof, adultKnown) { return photoVisibleToOthers(prof) && !!prof.tv && (!!adultKnown || !!prof.bdGuard); }

export async function reencode(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(typeof dataUrl === "string" ? dataUrl : "");
  if (!m || dataUrl.length > MAX_INPUT_BYTES * 1.4) return { error: "Gambar tidak sah atau terlalu besar (maksimum kira-kira 600 KB; JPG, PNG atau WebP sahaja)." };
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length || buf.length > MAX_INPUT_BYTES) return { error: "Gambar tidak sah atau terlalu besar (maksimum kira-kira 600 KB; JPG, PNG atau WebP sahaja)." };
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(buf, { limitInputPixels: 24_000_000, failOn: "error" }).metadata();
    if (!FORMATS.includes(meta.format)) return { error: "Hanya JPG, PNG atau WebP dibenarkan." };
    if (!meta.width || !meta.height || meta.width < 32 || meta.height < 32) return { error: "Gambar terlalu kecil." };
    const out = await sharp(buf, { limitInputPixels: 24_000_000, failOn: "error" }).rotate().resize(256, 256, { fit: "cover" }).webp({ quality: 78 }).toBuffer();
    return { b64: out.toString("base64"), bytes: out.length };
  } catch { return { error: "Gambar tidak dapat diproses. Cuba gambar lain (JPG, PNG atau WebP)." }; }
}
