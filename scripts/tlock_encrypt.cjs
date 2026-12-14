// Lock a writeup with a drand time-lock (quicknet) until a given date.
//
//   node scripts/tlock_encrypt.cjs <slug> <unlock-ISO-date>
//   e.g. node scripts/tlock_encrypt.cjs dutybound 2027-01-31T22:59:00Z
//
// Input: a PLAIN _machines/<slug>.md (real front matter + body whose images point to
// /assets/machines/<slug>/...). Inlines those images, encrypts {markdown, images, tags}
// to the drand round for the date, and rewrites the file in place as a locked writeup
// (front matter + lock/unlock_date/unlock_round/cipher, body = just the HTB link line).
// Afterwards delete assets/machines/<slug>/ so the screenshots are not public.
const fs = require("fs");
const path = require("path");

const REPO = path.resolve(__dirname, "..");
const GENESIS = 1692803367, PERIOD = 3; // drand quicknet

const [slug, dateArg] = process.argv.slice(2);
if (!slug || !dateArg) throw new Error("usage: node scripts/tlock_encrypt.cjs <slug> <unlock-ISO-date>");
const unlockMs = Date.parse(dateArg);
if (isNaN(unlockMs)) throw new Error("bad date: " + dateArg);
const round = Math.floor((unlockMs / 1000 - GENESIS) / PERIOD) + 1;

globalThis.window = globalThis; globalThis.self = globalThis;
(0, eval)(fs.readFileSync(path.join(REPO, "assets/js/tlock.bundle.min.js"), "utf8"));
const TLock = globalThis.TLock;
if (!TLock || typeof TLock.encryptText !== "function") throw new Error("TLock.encryptText not found");

const mdPath = path.join(REPO, "_machines", slug + ".md");
const raw = fs.readFileSync(mdPath, "utf8");
const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
if (!m) throw new Error("no front matter in " + mdPath);
if (/^cipher:/m.test(m[1])) throw new Error(slug + " is already locked");
const fmLines = m[1].split(/\r?\n/).filter(l => !/^(lock|unlock_date|unlock_round|cipher|status):/.test(l));
const body = raw.slice(m[0].length).replace(/^\s+/, "");

const tagsLine = fmLines.find(l => /^tags:/.test(l)) || "";
const tags = (tagsLine.match(/\[(.*)\]/) || [, ""])[1].split(",").map(s => s.trim()).filter(Boolean);

const EXT = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const refRe = new RegExp("\\]\\(\\s*(/assets/machines/" + slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/[^)\\s]+?)\\s*\\)", "g");
const names = new Set(); let mm;
while ((mm = refRe.exec(body)) !== null) names.add(mm[1]);
const images = [];
for (const name of names) {
  const p = path.join(REPO, name.replace(/^\//, ""));
  if (!fs.existsSync(p)) throw new Error("missing image " + p);
  images.push({ name, dataUrl: `data:${EXT[path.extname(p).toLowerCase()] || "application/octet-stream"};base64,${fs.readFileSync(p).toString("base64")}` });
}

const link = (body.match(/^\[[^\]]+\]\(https:\/\/app\.hackthebox\.com[^)]*\)/m) || [""])[0];

(async () => {
  const armored = await TLock.encryptText(round, JSON.stringify({ markdown: body, images, tags }));
  const cipher = Buffer.from(armored, "utf8").toString("base64");
  const out = ["---", ...fmLines, "lock: timelock",
    "unlock_date: " + new Date(unlockMs).toISOString(), "unlock_round: " + round,
    'cipher: "' + cipher + '"', "---", "", link, ""].join("\n");
  fs.writeFileSync(mdPath, out, "utf8");
  console.log(`[${slug}] locked until ${new Date(unlockMs).toISOString()} (round ${round}); ${images.length} images, ${(cipher.length / 1048576).toFixed(2)} MB cipher`);
  console.log(`Now delete assets/machines/${slug}/ so the screenshots are not public.`);
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
