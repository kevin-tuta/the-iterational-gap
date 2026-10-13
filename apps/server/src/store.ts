import type { ChainState, PatchSquare, RoomState } from "@dtg/core";

/** The few operations the store needs from a key/value table. The Durable Object backs this with SQLite. */
export interface Rows {
  readAll(): Record<string, string>;
  write(key: string, value: string): void;
  remove(key: string): void;
}

export interface SavedRoom {
  state: RoomState;
  /** When the room became empty (nobody connected), or null while someone is connected. */
  idleSince: number | null;
}

export interface StateStore {
  load(): SavedRoom | null;
  save(state: RoomState, idleSince: number | null): void;
  clear(): void;
}

/**
 * Persists the room as several rows instead of one: the core state, one row per chain and one per drawn
 * square of a Patchwork sheet (drawings are large and a single SQLite value is capped at 2 MB), and a
 * small meta row. Rows that
 * did not change since the last save are not written again, so the usual save costs one or two writes.
 */
export class ChunkedStore implements StateStore {
  private written = new Map<string, string>();

  constructor(private readonly rows: Rows) {}

  load(): SavedRoom | null {
    const all = this.rows.readAll();
    const core = all["core"];
    const meta = all["meta"];
    if (core === undefined || meta === undefined) return null;
    try {
      const state = JSON.parse(core) as RoomState;
      const m = JSON.parse(meta) as { idleSince: number | null; chains: number };
      if (state.game) {
        state.game.chains = Array.from({ length: m.chains }, (_, i) => {
          const row = all[`chain:${i}`];
          if (row === undefined) throw new Error(`missing chain ${i}`);
          return JSON.parse(row) as ChainState;
        });
      }
      // A Patchwork square saved as `true` has its own row.
      state.patch?.sheets.forEach((sheet, i) => {
        sheet.squares = sheet.squares.map((q, j) => {
          if (q === null) return null;
          const row = all[`patch:${i}:${j}`];
          if (row === undefined) throw new Error(`missing square ${i}:${j}`);
          return JSON.parse(row) as PatchSquare;
        });
      });
      this.written = new Map(Object.entries(all));
      return { state, idleSince: m.idleSince };
    } catch {
      return null;
    }
  }

  save(state: RoomState, idleSince: number | null): void {
    const chains = state.game?.chains ?? [];
    const sheets = state.patch?.sheets ?? [];
    const core = {
      ...state,
      ...(state.game ? { game: { ...state.game, chains: [] } } : {}),
      ...(state.patch ? { patch: { ...state.patch, sheets: sheets.map((sh) => ({ ...sh, squares: sh.squares.map((q) => (q === null ? null : true)) })) } } : {}),
    };
    const next = new Map<string, string>();
    next.set("core", JSON.stringify(core));
    chains.forEach((c, i) => next.set(`chain:${i}`, JSON.stringify(c)));
    sheets.forEach((sh, i) =>
      sh.squares.forEach((q, j) => {
        if (q !== null) next.set(`patch:${i}:${j}`, JSON.stringify(q));
      }),
    );
    next.set("meta", JSON.stringify({ idleSince, chains: chains.length }));

    for (const [k, v] of next) if (this.written.get(k) !== v) this.rows.write(k, v);
    for (const k of this.written.keys()) if (!next.has(k)) this.rows.remove(k);
    this.written = next;
  }

  clear(): void {
    for (const k of this.written.keys()) this.rows.remove(k);
    this.written = new Map();
  }
}
