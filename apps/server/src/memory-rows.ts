import type { Rows } from "./store.js";

/** An in-memory `Rows` for tests, counting writes. */
export function memoryRows(): Rows & { data: Record<string, string>; writes: number } {
  const data: Record<string, string> = {};
  const rows = {
    data,
    writes: 0,
    readAll: () => ({ ...data }),
    write(k: string, v: string) {
      rows.writes++;
      data[k] = v;
    },
    remove(k: string) {
      delete data[k];
    },
  };
  return rows;
}
