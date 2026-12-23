// Decodes a QR PNG (argv[2]) and prints its text. Test helper only.
import sharp from "sharp"; import jsQR from "jsqr";
const { data, info } = await sharp(process.argv[2]).flatten({ background: "#fff" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const r = jsQR(new Uint8ClampedArray(data), info.width, info.height); console.log(r ? r.data : "");
