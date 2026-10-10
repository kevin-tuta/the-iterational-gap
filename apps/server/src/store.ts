import type { ChainState, RoomState } from "@dtg/core";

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
 * Persists the room as several rows instead of one: the core state, one row per chain (drawings
 * make chains large and a single SQLite value is capped at 2 MB), and a small meta row. Rows that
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
      this.written = new Map(Object.entries(all));
      return { state, idleSince: m.idleSince };
    } catch {
      return null;
    }
  }

  save(state: RoomState, idleSince: number | null): void {
    const chains = state.game?.chains ?? [];
    const core = state.game ? { ...state, game: { ...state.game, chains: [] } } : state;
    const next = new Map<string, string>();
    next.set("core", JSON.stringify(core));
    chains.forEach((c, i) => next.set(`chain:${i}`, JSON.stringify(c)));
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
