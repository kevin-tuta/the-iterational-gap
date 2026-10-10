// Builds the drawing lab into one self-contained HTML file: dist/drawing-lab.html.
// `node build.mjs --serve` rebuilds on change and serves it on http://localhost:5173 (and your LAN IP).
import { build, context } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "dist");
mkdirSync(out, { recursive: true });

const options = {
  entryPoints: [join(here, "src/main.ts")],
  bundle: true,
  format: "iife",
  target: ["es2020", "safari15"],
  minify: true,
  write: false,
  legalComments: "none",
};

const page = (js) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#111214">
<meta name="apple-mobile-web-app-capable" content="yes">
<title>Drawing Lab</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>:root{color-scheme:dark}body{background:#111214}</style>
</head>
<body>
<script>${js.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>
`;

// Same page without the document skeleton, for hosts that wrap it (e.g. a Claude artifact).
const fragment = (js) => `<title>Drawing Lab</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&display=swap">
<style>:root{color-scheme:dark}html,body{background:#111214}</style>
<script>${js.replace(/<\/script/gi, "<\\/script")}</script>
`;

function emit(result) {
  const js = result.outputFiles[0].text;
  writeFileSync(join(out, "drawing-lab.html"), page(js));
  writeFileSync(join(out, "drawing-lab.fragment.html"), fragment(js));
  console.log(`dist/drawing-lab.html (${(js.length / 1024).toFixed(0)} KB of script)`);
}

if (process.argv.includes("--serve")) {
  const { createServer } = await import("node:http");
  const { readFileSync } = await import("node:fs");
  const ctx = await context({ ...options, plugins: [{ name: "emit", setup: (b) => b.onEnd((r) => r.errors.length || emit(r)) }] });
  await ctx.watch();
  createServer((_, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(readFileSync(join(out, "drawing-lab.html")));
  }).listen(5173, "0.0.0.0", () => console.log("Serving on http://localhost:5173 — phones on the same Wi-Fi can use this computer's IP"));
} else {
  emit(await build(options));
}
