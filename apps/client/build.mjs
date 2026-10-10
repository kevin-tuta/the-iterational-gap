// Builds the web client into dist/: index.html plus one hashed script (assets/app-<hash>.js).
//   node build.mjs           production build
//   node build.mjs --watch   rebuild on every change (refresh the page to pick it up)
// The Worker in apps/server serves dist/ as static assets (see its wrangler.jsonc), so the page and the
// room WebSocket share one origin, which the server's origin check requires.
import { build, context } from "esbuild";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import { deflateSync } from "node:zlib";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "dist");
const assets = join(out, "assets");
const watch = process.argv.includes("--watch");

// The game's name as the phone shows it (Home Screen label, app switcher). Keep in step with S.appName.
const APP_NAME = "The Iterational Gap";
const SHORT_NAME = "Iterational Gap";
const BG = "#111214";
const ACCENT = [0xff, 0x7a, 0x45];

const favicon =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#FF7A45"/><path d="M9 23l1-5 9-9 4 4-9 9z" fill="none" stroke="#111214" stroke-width="2" stroke-linejoin="round"/></svg>',
  );

const page = (script) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#111214">
<meta name="color-scheme" content="dark">
<title>${APP_NAME}</title>
<link rel="icon" href="${favicon}">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icon-180.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="${SHORT_NAME}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap">
<style>:root{color-scheme:dark}html,body{margin:0;background:#111214}</style>
</head>
<body>
<div id="root"></div>
<noscript>This game needs JavaScript.</noscript>
<script src="/assets/${script}" defer></script>
</body>
</html>
`;

const options = {
  entryPoints: [join(here, "src/main.tsx")],
  bundle: true,
  format: "iife",
  target: ["es2020", "safari15"],
  jsx: "automatic",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  legalComments: "none",
  outdir: assets,
  entryNames: "app-[hash]",
  metafile: true,
  define: { "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production") },
  logLevel: "info",
};

function emit(result) {
  const file = Object.keys(result.metafile.outputs).map((f) => basename(f)).find((f) => f.endsWith(".js"));
  if (!file) throw new Error("esbuild produced no script");
  writeFileSync(join(out, "index.html"), page(file));
  // Drop scripts from earlier rebuilds.
  for (const f of readdirSync(assets)) if (f !== file) rmSync(join(assets, f), { force: true });
  console.log(`dist/index.html -> assets/${file}`);
}

// Home Screen app: added to the Home Screen, the game opens with no browser bars (the only way on iPhone).
// The icon is drawn here (the pen mark from the favicon on the accent colour) so the build needs no image tools.
function writeAppFiles() {
  const manifest = {
    name: APP_NAME,
    short_name: SHORT_NAME,
    start_url: "/",
    scope: "/",
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    background_color: BG,
    theme_color: BG,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
  writeFileSync(join(out, "manifest.webmanifest"), JSON.stringify(manifest, null, 2));
  for (const size of [180, 192, 512]) writeFileSync(join(out, `icon-${size}.png`), iconPng(size));
}

/** The pen mark (same outline as the favicon, in a 32-unit box) as an anti-aliased PNG. */
function iconPng(size) {
  const pts = [[9, 23], [10, 18], [19, 9], [23, 13], [14, 22], [9, 23]];
  const k = size / 32;
  const half = (2.2 * k) / 2;
  const segs = pts.slice(1).map((p, i) => [pts[i][0] * k, pts[i][1] * k, p[0] * k, p[1] * k]);
  const dist = (x, y, [ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
  const ink = [0x11, 0x12, 0x14];
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1);
    rows[row] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const d = Math.min(...segs.map((s) => dist(x + 0.5, y + 0.5, s)));
      const a = Math.max(0, Math.min(1, half + 0.5 - d));
      for (let c = 0; c < 3; c++) rows[row + 1 + x * 3 + c] = Math.round(ACCENT[c] * (1 - a) + ink[c] * a);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Never delete dist/ itself: wrangler watches it, and removing the folder mid-run can break its own rebuild.
// Stale scripts from earlier builds are removed in emit() once the new one exists.
mkdirSync(assets, { recursive: true });
writeAppFiles();

if (watch) {
  const ctx = await context({ ...options, plugins: [{ name: "emit", setup: (b) => b.onEnd((r) => r.errors.length || emit(r)) }] });
  await ctx.watch();
  console.log("Watching apps/client/src. Serve it with `pnpm server:dev` and refresh the page after each rebuild.");
} else {
  emit(await build(options));
}
