import { describe, expect, it } from "vitest";
import { answerForSeat, seatHeldElsewhere, type ChannelLike } from "./seat-presence.js";

/** An in-memory BroadcastChannel: a message reaches every other open channel, asynchronously. */
const bus = () => {
  const open = new Set<ChannelLike>();
  const factory = (): ChannelLike => {
    const ch: ChannelLike = {
      onmessage: null,
      postMessage(message) {
        for (const other of open) {
          if (other !== ch) queueMicrotask(() => other.onmessage?.({ data: structuredClone(message) }));
        }
      },
      close() {
        open.delete(ch);
      },
    };
    open.add(ch);
    return ch;
  };
  return { factory, open };
};

describe("seat presence between tabs", () => {
  it("a tab holding the seat answers, so a new tab does not take it over", async () => {
    const b = bus();
    const stop = answerForSeat(() => "t1", b.factory);
    expect(await seatHeldElsewhere("t1", b.factory, 50)).toBe(true);
    stop();
  });

  it("nobody answers for a seat no open tab holds (closed or suspended tab)", async () => {
    const b = bus();
    const stop = answerForSeat(() => "someone-else", b.factory);
    expect(await seatHeldElsewhere("t1", b.factory, 30)).toBe(false);
    stop();
    expect(await seatHeldElsewhere("someone-else", b.factory, 30)).toBe(false);
  });

  it("a tab that left its seat stops answering", async () => {
    const b = bus();
    let token: string | null = "t1";
    const stop = answerForSeat(() => token, b.factory);
    token = null;
    expect(await seatHeldElsewhere("t1", b.factory, 30)).toBe(false);
    stop();
    expect(b.open.size).toBe(0);
  });

  it("without BroadcastChannel the seat is free to take over", async () => {
    expect(await seatHeldElsewhere("t1", () => null, 30)).toBe(false);
    const stop = answerForSeat(() => "t1", () => null);
    stop();
  });

  it("ignores stray messages", async () => {
    const b = bus();
    const stray = b.factory();
    const stop = answerForSeat(() => "t1", b.factory);
    stray.postMessage("hello");
    stray.postMessage({ type: "here", token: "t1", nonce: "not-yours" });
    expect(await seatHeldElsewhere("t2", b.factory, 30)).toBe(false);
    stop();
    stray.close();
  });
});
