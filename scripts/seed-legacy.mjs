// TEST ONLY. Preloaded into a dev server (NODE_OPTIONS="--import /abs/path/scripts/seed-legacy.mjs") to create old-style
// nickname scores exactly as the pre-dropdown app stored them (lower-case nickname key, no participant id).
import { db, GK } from "../lib/store.js";
const at = Date.now() - 86400000, d = db();
await d.hset(GK.board("catcher"), { uibot: { nick: "UiBot", score: 777, mode: null, at }, adam: { nick: "Adam", score: 500, mode: null, at } });
await d.hset(GK.board("memory"), { oldmem: { nick: "OldMem", score: 300, mode: "mudah", at } });
