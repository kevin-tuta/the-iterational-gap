// Builds the web client into dist/: index.html plus one hashed script (assets/app-<hash>.js).
//   node build.mjs           production build
//   node build.mjs --watch   rebuild on every change (refresh the page to pick it up)
// The Worker in apps/server serves dist/ as static assets (see its wrangler.jsonc), so the page and the
// room WebSocket share one origin, which the server's origin check requires.
import { build, context } from "esbuild";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, watch as watchFiles, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { syncLibrary } from "./music-library.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "dist");
const assets = join(out, "assets");
const watch = process.argv.includes("--watch");
// Songs for the big screen, sorted into genre and playlist folders (see music-library.mjs and music/README.md).
const musicRoot = join(here, "../../music");

function music() {
  const m = syncLibrary(musicRoot, out);
  console.log(`music: ${m.tracks} songs in ${m.playlists} playlists, ${m.genres} genres`);
  for (const f of m.tooBig) console.warn(`music: ${f} is over 25 MB, which Cloudflare won't serve: make it smaller`);
}

const favicon =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#FF7A45"/><path d="M9 23l1-5 9-9 4 4-9 9z" fill="none" stroke="#111214" stroke-width="2" stroke-linejoin="round"/></svg>',
  );

const page = (script) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#111214">
<meta name="color-scheme" content="dark">
<title>Game Room</title>
<link rel="icon" href="${favicon}">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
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

// "Add to Home screen" on Android opens the game full screen, like an app.
const iconSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#FF7A45"/><path d="M150 370l16-80 144-144 64 64-144 144z" fill="none" stroke="#111214" stroke-width="30" stroke-linejoin="round"/></svg>';
const manifest = {
  name: "Game Room",
  short_name: "Game Room",
  start_url: "/",
  display: "fullscreen",
  orientation: "any",
  background_color: "#111214",
  theme_color: "#111214",
  icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
};

function emit(result) {
  writeFileSync(join(out, "manifest.webmanifest"), JSON.stringify(manifest, null, 2));
  writeFileSync(join(out, "icon.svg"), iconSvg);
  // Files served as they are: the country outlines for the map game (see scripts/build-map-data.mjs for where they come from).
  if (existsSync(join(here, "public"))) cpSync(join(here, "public"), out, { recursive: true });
  // The flags Pinpoint asks about, from the flag-icons package (MIT): served at /map/flags/<code>.svg.
  cpSync(join(here, "node_modules/flag-icons/flags/4x3"), join(out, "map/flags"), { recursive: true });
  cpSync(join(here, "node_modules/flag-icons/LICENSE"), join(out, "map/flags/LICENSE"));
  const file = Object.keys(result.metafile.outputs).map((f) => basename(f)).find((f) => f.endsWith(".js"));
  if (!file) throw new Error("esbuild produced no script");
  writeFileSync(join(out, "index.html"), page(file));
  music();
  // Drop scripts from earlier rebuilds.
  for (const f of readdirSync(assets)) if (f !== file) rmSync(join(assets, f), { force: true });
  console.log(`dist/index.html -> assets/${file}`);
}

// Never delete dist/ itself: wrangler watches it, and removing the folder mid-run can break its own rebuild.
// Stale scripts from earlier builds are removed in emit() once the new one exists.
mkdirSync(assets, { recursive: true });

if (watch) {
  const ctx = await context({ ...options, plugins: [{ name: "emit", setup: (b) => b.onEnd((r) => r.errors.length || emit(r)) }] });
  await ctx.watch();
  // New or removed songs show up on the next page refresh.
  if (existsSync(musicRoot)) {
    let soon = null;
    watchFiles(musicRoot, { recursive: true }, () => {
      clearTimeout(soon);
      soon = setTimeout(music, 400);
    });
  }
  console.log("Watching apps/client/src. Serve it with `pnpm server:dev` and refresh the page after each rebuild.");
} else {
  emit(await build(options));
}
