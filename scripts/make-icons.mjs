// Generates the neutral PWA icons (original artwork: gold gift box with ribbon on burgundy). Run: node scripts/make-icons.mjs
import sharp from "sharp";
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#691A2C"/>
<g transform="translate(256 262) scale(${1 - pad}) translate(-256 -262)">
<rect x="110" y="236" width="292" height="190" rx="18" fill="#FFF3DC"/><rect x="92" y="190" width="328" height="64" rx="16" fill="#D9BA76"/>
<rect x="228" y="190" width="56" height="236" fill="#691A2C" opacity=".9"/>
<path d="M256 190c-30-70-110-70-110-22 0 34 70 30 110 22zM256 190c30-70 110-70 110-22 0 34-70 30-110 22z" fill="#D9BA76" stroke="#FFF3DC" stroke-width="6"/>
<circle cx="256" cy="186" r="20" fill="#173F30"/>
<path d="M392 96l10 26 26 10-26 10-10 26-10-26-26-10 26-10z" fill="#D9BA76"/></g></svg>`;
for (const [name, size, pad] of [["icon-192", 192, 0.06], ["icon-512", 512, 0.06], ["maskable-512", 512, 0.22], ["apple-touch-icon", 180, 0.1]]) await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(`public/icons/${name}.png`);
console.log("icons written");
