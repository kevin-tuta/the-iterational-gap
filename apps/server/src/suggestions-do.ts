import { DurableObject } from "cloudflare:workers";
import { SUGGESTION_LIMITS, type NewSuggestion, type Suggestion, type SuggestionKind } from "./suggestions.js";

/** The one Durable Object (named "all") that holds the suggestion box, in SQLite. */
export class SuggestionsDO extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS suggestions (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, name TEXT, room TEXT)",
    );
  }

  add(s: NewSuggestion): number {
    const sql = this.ctx.storage.sql;
    const id = Number(sql.exec("INSERT INTO suggestions (at, kind, text, name, room) VALUES (?, ?, ?, ?, ?) RETURNING id", Date.now(), s.kind, s.text, s.name, s.room).one()["id"]);
    // A flood can't grow the box without end: past the cap the oldest go.
    sql.exec("DELETE FROM suggestions WHERE id NOT IN (SELECT id FROM suggestions ORDER BY id DESC LIMIT ?)", SUGGESTION_LIMITS.max);
    return id;
  }

  list(): Suggestion[] {
    return this.ctx.storage.sql
      .exec("SELECT id, at, kind, text, name, room FROM suggestions ORDER BY id DESC")
      .toArray()
      .map((r) => ({
        id: Number(r["id"]),
        at: Number(r["at"]),
        kind: String(r["kind"]) as SuggestionKind,
        text: String(r["text"]),
        name: r["name"] === null ? null : String(r["name"]),
        room: r["room"] === null ? null : String(r["room"]),
      }));
  }

  remove(id: number): void {
    this.ctx.storage.sql.exec("DELETE FROM suggestions WHERE id = ?", id);
  }
}
