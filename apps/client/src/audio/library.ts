/**
 * The songs in the repo's music/ folder, as the build lists them in /music/index.json (see
 * apps/client/music-library.mjs): genres, each with playlists of tracks.
 */

export interface Track {
  title: string;
  url: string;
}
export interface Playlist {
  name: string;
  tracks: readonly Track[];
}
export interface Genre {
  name: string;
  playlists: readonly Playlist[];
}
/** Which playlist is playing. `playlist` null is every song in the genre. */
export interface ListChoice {
  genre: string;
  playlist: string | null;
}

const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

/** The library from index.json, keeping only what's well formed (and only /music/ links). */
export function parseLibrary(raw: unknown): Genre[] {
  const genres = (raw as { genres?: unknown } | null)?.genres;
  if (!Array.isArray(genres)) return [];
  const out: Genre[] = [];
  for (const g of genres) {
    const name = str((g as Genre)?.name, 200);
    const lists = (g as { playlists?: unknown })?.playlists;
    if (!name || !Array.isArray(lists)) continue;
    const playlists: Playlist[] = [];
    for (const p of lists) {
      const pname = str((p as Playlist)?.name, 200);
      const tracks = (p as { tracks?: unknown })?.tracks;
      if (!pname || !Array.isArray(tracks)) continue;
      const ok: Track[] = [];
      for (const t of tracks) {
        const title = str((t as Track)?.title, 300);
        const url = str((t as Track)?.url, 2000);
        if (title && url && url.startsWith("/music/")) ok.push({ title, url });
      }
      if (ok.length) playlists.push({ name: pname, tracks: ok });
    }
    if (playlists.length) out.push({ name, playlists });
  }
  return out;
}

/** The tracks of a choice, or null when it isn't in the library (any more). */
export function tracksOf(library: readonly Genre[], choice: ListChoice): readonly Track[] | null {
  const genre = library.find((g) => g.name === choice.genre);
  if (!genre) return null;
  if (choice.playlist === null) return genre.playlists.flatMap((p) => p.tracks);
  return genre.playlists.find((p) => p.name === choice.playlist)?.tracks ?? null;
}

/**
 * The order to play `n` tracks in: as listed, or shuffled. `first`, when given, plays first (so turning
 * shuffle on or off doesn't cut the song that's playing).
 */
export function playOrder(n: number, shuffle: boolean, first: number | null = null, random: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  if (shuffle)
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
  if (first === null || first < 0 || first >= n) return order;
  if (!shuffle) return [...order.slice(first), ...order.slice(0, first)];
  return [first, ...order.filter((i) => i !== first)];
}
