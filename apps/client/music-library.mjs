// The music library: songs dropped into the repo's music/ folder, sorted into genres and playlists by folder.
//
//   music/<Genre>/<Playlist>/<song files>     a playlist in that genre
//   music/<Genre>/<song files>                songs straight in a genre folder make a playlist named after the genre
//
// Deeper folders inside a playlist are played as part of it, folder by folder. Songs play in file-name order
// (numbers count as numbers, so "2 ..." comes before "10 ..."), or shuffled. The build copies them into
// dist/music/ and writes dist/music/index.json, which the big screen reads.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";

export const AUDIO = new Set([".mp3", ".m4a", ".aac", ".ogg", ".oga", ".opus", ".wav", ".flac", ".webm"]);
/** Cloudflare serves no single file bigger than this. */
const MAX_BYTES = 25 * 1024 * 1024;
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const hidden = (name) => name.startsWith(".") || name.startsWith("_");
const isAudio = (name) => AUDIO.has(extname(name).toLowerCase());

/** A song's title from its file name: no extension, no leading track number, underscores as spaces. */
export function titleOf(file) {
  const base = file.slice(0, file.length - extname(file).length);
  const title = base
    .replace(/^\d{1,3}\s*[-._)]\s*/, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return title || base;
}

function entries(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !hidden(e.name))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** Every song under a folder, its own songs first, then each sub-folder's in order. */
function songsIn(dir) {
  const list = entries(dir);
  return [
    ...list.filter((e) => e.isFile() && isAudio(e.name)).map((e) => join(dir, e.name)),
    ...list.filter((e) => e.isDirectory()).flatMap((e) => songsIn(join(dir, e.name))),
  ];
}

/** The library as found on disk: genres, their playlists, and each song's path relative to `root`. */
export function scanLibrary(root) {
  if (!existsSync(root)) return [];
  const genres = [];
  for (const g of entries(root).filter((e) => e.isDirectory())) {
    const dir = join(root, g.name);
    const playlists = [];
    const loose = entries(dir).filter((e) => e.isFile() && isAudio(e.name));
    if (loose.length) playlists.push({ name: g.name, files: loose.map((e) => join(dir, e.name)) });
    for (const p of entries(dir).filter((e) => e.isDirectory())) {
      const files = songsIn(join(dir, p.name));
      if (files.length) playlists.push({ name: p.name, files });
    }
    if (playlists.length)
      genres.push({
        name: g.name,
        playlists: playlists.map((p) => ({ name: p.name, files: p.files.map((f) => relative(root, f).split(sep).join("/")) })),
      });
  }
  return genres;
}

const urlOf = (path) => "/music/" + path.split("/").map(encodeURIComponent).join("/");

/** Every file under a folder, relative to it, with "/" between folders. */
function filesUnder(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? filesUnder(p, base) : [relative(base, p).split(sep).join("/")];
  });
}

/**
 * Copies the library into `out`/music (only songs that are new or changed), removes songs taken out of the
 * folder, and writes the list. Returns what it found, for the build's log.
 */
export function syncLibrary(root, out) {
  const genres = scanLibrary(root);
  const dest = join(out, "music");
  mkdirSync(dest, { recursive: true });
  const wanted = new Set(genres.flatMap((g) => g.playlists.flatMap((p) => p.files)));
  const tooBig = [];
  for (const path of wanted) {
    const from = join(root, ...path.split("/"));
    const to = join(dest, ...path.split("/"));
    const a = statSync(from);
    if (a.size > MAX_BYTES) tooBig.push(path);
    const b = existsSync(to) ? statSync(to) : null;
    if (b && b.size === a.size && b.mtimeMs >= a.mtimeMs) continue;
    mkdirSync(join(to, ".."), { recursive: true });
    copyFileSync(from, to);
  }
  for (const path of filesUnder(dest)) if (path !== "index.json" && !wanted.has(path)) rmSync(join(dest, ...path.split("/")), { force: true });
  const index = {
    genres: genres.map((g) => ({
      name: g.name,
      playlists: g.playlists.map((p) => ({ name: p.name, tracks: p.files.map((f) => ({ title: titleOf(f.split("/").pop()), url: urlOf(f) })) })),
    })),
  };
  writeFileSync(join(dest, "index.json"), JSON.stringify(index));
  return { genres: genres.length, playlists: genres.reduce((n, g) => n + g.playlists.length, 0), tracks: wanted.size, tooBig };
}
