import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error: a plain build script, no types
import { scanLibrary, syncLibrary, titleOf } from "../../music-library.mjs";
import { parseLibrary, playOrder, tracksOf } from "./library.js";

const dirs: string[] = [];
// Scratch folders in the client's own cache (tests here may use only fs, path and url).
const cache = fileURLToPath(new URL("../../node_modules/.cache/", import.meta.url));
const temp = (): string => {
  mkdirSync(cache, { recursive: true });
  const d = mkdtempSync(join(cache, "music-"));
  dirs.push(d);
  return d;
};
const put = (root: string, path: string, body = "x"): void => {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), body);
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("the music folder", () => {
  it("names songs from their files", () => {
    expect(titleOf("03_Rainy_day.mp3")).toBe("Rainy day");
    expect(titleOf("12 - Night Drive.m4a")).toBe("Night Drive");
    expect(titleOf("1. Intro.ogg")).toBe("Intro");
    expect(titleOf("2049.mp3")).toBe("2049");
  });

  it("sorts folders into genres and playlists, in file-name order, skipping the rest", () => {
    const root = temp();
    put(root, "Lofi/Study/10 Ten.mp3");
    put(root, "Lofi/Study/2 Two.mp3");
    put(root, "Lofi/Study/notes.txt");
    put(root, "Lofi/Study/.hidden.mp3");
    put(root, "Lofi/Study/Disc 2/1 Bonus.mp3");
    put(root, "Lofi/Loose.mp3");
    put(root, "Lofi/Empty/readme.md");
    put(root, "_Drafts/Thing/a.mp3");
    put(root, "Top level.mp3");
    expect(scanLibrary(root)).toEqual([
      {
        name: "Lofi",
        playlists: [
          { name: "Lofi", files: ["Lofi/Loose.mp3"] },
          { name: "Study", files: ["Lofi/Study/2 Two.mp3", "Lofi/Study/10 Ten.mp3", "Lofi/Study/Disc 2/1 Bonus.mp3"] },
        ],
      },
    ]);
  });

  it("copies the songs into the app, with a list, and removes ones taken out", () => {
    const root = temp();
    const out = temp();
    put(root, "Party/Mix/a b.mp3", "aaa");
    put(root, "Party/Mix/c.mp3", "c");
    expect(syncLibrary(root, out)).toMatchObject({ genres: 1, playlists: 1, tracks: 2 });
    expect(readFileSync(join(out, "music/Party/Mix/a b.mp3"), "utf8")).toBe("aaa");
    const index = JSON.parse(readFileSync(join(out, "music/index.json"), "utf8"));
    expect(index.genres[0].playlists[0].tracks[0]).toEqual({ title: "a b", url: "/music/Party/Mix/a%20b.mp3" });
    // A changed song is copied again; a removed one leaves the app.
    put(root, "Party/Mix/a b.mp3", "new");
    utimesSync(join(root, "Party/Mix/a b.mp3"), new Date(), new Date(Date.now() + 5000));
    rmSync(join(root, "Party/Mix/c.mp3"));
    syncLibrary(root, out);
    expect(readFileSync(join(out, "music/Party/Mix/a b.mp3"), "utf8")).toBe("new");
    expect(existsSync(join(out, "music/Party/Mix/c.mp3"))).toBe(false);
  });

  it("with no music folder, lists nothing", () => {
    const out = temp();
    expect(syncLibrary(join(out, "nowhere"), out).tracks).toBe(0);
    expect(JSON.parse(readFileSync(join(out, "music/index.json"), "utf8"))).toEqual({ genres: [] });
  });
});

describe("the library on the big screen", () => {
  const lib = parseLibrary({
    genres: [
      { name: "Lofi", playlists: [{ name: "A", tracks: [{ title: "1", url: "/music/1.mp3" }, { title: "bad", url: "https://elsewhere/x.mp3" }] }, { name: "B", tracks: [{ title: "2", url: "/music/2.mp3" }] }] },
      { name: "Empty", playlists: [{ name: "C", tracks: [] }] },
      { nope: true },
    ],
  });

  it("keeps only well-formed songs from this site", () => {
    expect(lib).toEqual([{ name: "Lofi", playlists: [{ name: "A", tracks: [{ title: "1", url: "/music/1.mp3" }] }, { name: "B", tracks: [{ title: "2", url: "/music/2.mp3" }] }] }]);
    expect(parseLibrary(null)).toEqual([]);
    expect(parseLibrary({ genres: "x" })).toEqual([]);
  });

  it("finds a playlist, or the whole genre", () => {
    expect(tracksOf(lib, { genre: "Lofi", playlist: "B" })?.map((t) => t.title)).toEqual(["2"]);
    expect(tracksOf(lib, { genre: "Lofi", playlist: null })?.map((t) => t.title)).toEqual(["1", "2"]);
    expect(tracksOf(lib, { genre: "Lofi", playlist: "Gone" })).toBeNull();
    expect(tracksOf(lib, { genre: "Gone", playlist: null })).toBeNull();
  });

  it("plays in order or shuffled, keeping the current song first", () => {
    expect(playOrder(4, false)).toEqual([0, 1, 2, 3]);
    expect(playOrder(4, false, 2)).toEqual([2, 3, 0, 1]);
    let seed = 0.3;
    const random = (): number => (seed = (seed * 9301 + 0.49297) % 1);
    const s = playOrder(6, true, 4, random);
    expect(s[0]).toBe(4);
    expect([...s].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(playOrder(0, true)).toEqual([]);
  });
});
