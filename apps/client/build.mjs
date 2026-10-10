// Builds the web client into dist/: index.html plus one hashed script (assets/app-<hash>.js).
//   node build.mjs           production build
//   node build.mjs --watch   rebuild on every change (refresh the page to pick it up)
// The Worker in apps/server serves dist/ as static assets (see its wrangler.jsonc), so the page and the
// room WebSocket share one origin, which the server's origin check requires.
import { build, context } from "esbuild";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "dist");
const assets = join(out, "assets");
const watch = process.argv.includes("--watch");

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
<title>Drawing Telephone</title>
<link rel="icon" href="${favicon}">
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

// Never delete dist/ itself: wrangler watches it, and removing the folder mid-run can break its own rebuild.
// Stale scripts from earlier builds are removed in emit() once the new one exists.
mkdirSync(assets, { recursive: true });

if (watch) {
  const ctx = await context({ ...options, plugins: [{ name: "emit", setup: (b) => b.onEnd((r) => r.errors.length || emit(r)) }] });
  await ctx.watch();
  console.log("Watching apps/client/src. Serve it with `pnpm server:dev` and refresh the page after each rebuild.");
} else {
  emit(await build(options));
}
