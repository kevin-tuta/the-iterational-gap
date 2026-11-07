import { TOWNS_KINDS, townsTile } from "@dtg/protocol";
import { describe, expect, it } from "vitest";
import { houseSpots, onMap, tileGeometry } from "./geometry.js";

describe("tile geometry", () => {
  it("ties every road, city, field, monastery and garden of every tile to its segment in the rules", () => {
    for (const kind of TOWNS_KINDS) {
      const segs = townsTile(kind).segments;
      const g = tileGeometry(kind);
      for (const r of g.roads) expect(segs[r.seg]?.type, `${kind} road`).toBe("road");
      for (const c of g.cities) expect(segs[c.seg]?.type, `${kind} city`).toBe("city");
      // Every road and city segment is drawn.
      for (const [i, s] of segs.entries()) {
        if (s.type === "road") expect(g.roads.some((r) => r.seg === i), `${kind} road ${i}`).toBe(true);
        if (s.type === "city") expect(g.cities.some((c) => c.seg === i), `${kind} city ${i}`).toBe(true);
        if (s.type === "field") expect(g.fields.find((f) => f.seg === i)?.area.length ?? 0, `${kind} field ${i}`).toBeGreaterThan(10);
      }
      expect(g.cloister?.seg ?? -1).toBe(segs.findIndex((s) => s.type === "monastery" || s.type === "garden"));
    }
  });

  it("keeps a garden clear of where the abbot stands, so it shows round the abbot", () => {
    for (const kind of ["Eg", "Hg", "Ng", "Ug", "Vg"] as const) {
      const g = tileGeometry(kind).cloister!;
      expect(g.garden).toBe(true);
      expect(Math.min(g.w, g.h), kind).toBeGreaterThanOrEqual(36);
      const at = townsTile(kind).segments[g.seg]!.at;
      expect(Math.abs(at[0] - g.x) + Math.abs(at[1] - g.y), kind).toBeLessThan(2);
    }
  });

  it("finds houses in cities and trees in fields", () => {
    expect(houseSpots("C", 14).length).toBeGreaterThan(20);
    expect(houseSpots("E", 14).length).toBeGreaterThan(1);
    expect(tileGeometry("B").treeSpots.length).toBeGreaterThan(3);
  });

  it("places a tile's shapes on the map as the tile lies", () => {
    expect(onMap({ x: 2, y: -1, kind: "U", rot: 1 }, "M50,0 L50,100")).toBe("M300,-50 L200,-50");
  });
});
