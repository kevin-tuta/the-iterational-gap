import { useEffect, useState } from "react";
import { HARVEST_COSTS, HARVEST_DEV_CARDS, HARVEST_RESOURCES, harvestGeometry, type HarvestBuy, type HarvestCards, type HarvestDev, type HarvestEvent, type HarvestResource, type PlayerId, type ServerMessageOf } from "@dtg/protocol";
import { CLASSIC, seatColour, type HarvestTheme } from "../harvest/theme.js";
import { hostOf, isHost, playerName, screenHosts, type RoomView } from "../room-state.js";
import { S } from "../strings.js";
import type { UseRoom } from "../use-room.js";
import { EventFlash, type FlashTone } from "./BigFlash.js";
import { ConfirmButton } from "./ConfirmButton.js";
import { GameHeader } from "./GameBits.js";
import { HarvestBoard, type BoardMode } from "./HarvestBoard.js";
import { Icon } from "./Icon.js";
import { RuleBookButton } from "./RuleBook.js";

/**
 * Hex Harvest's screens. A phone shows the player's own cards and, on their turn, the board to tap places
 * on, the build menu, trading and their development cards; between turns it answers offers. The big screen
 * shows the board, the dice, whose turn it is, open offers and everyone's public numbers.
 */

type Board = Omit<ServerMessageOf<"harvestBoard">, "v">;
const theme: HarvestTheme = CLASSIC;

const leaveLabel = (
  <>
    <Icon name="leave" size={16} /> {S.lobby.leave}
  </>
);

function PageFoot({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="imp-foot">
      <RuleBookButton game="harvest" />
      <ConfirmButton className="linkish centered" label={leaveLabel} armedLabel={S.lobby.leaveConfirm} onConfirm={onLeave} />
    </div>
  );
}

const count = (c: HarvestCards | null | undefined): number => HARVEST_RESOURCES.reduce((a, r) => a + (c?.[r] ?? 0), 0);
const has = (hand: HarvestCards | null | undefined, cost: HarvestCards): boolean => HARVEST_RESOURCES.every((r) => (hand?.[r] ?? 0) >= (cost[r] ?? 0));
const colourOf = (b: Board, id: PlayerId) => seatColour(b.players.find((p) => p.id === id)?.colour ?? 0);

/** A player's name with their colour beside it. */
function Who({ b, view, id }: { b: Board; view: RoomView; id: PlayerId }) {
  const c = colourOf(b, id);
  return (
    <span className="hv-who">
      <span className="hv-dot" style={{ background: c.fill, borderColor: c.edge }} aria-hidden="true" />
      {id === view.you ? S.lobby.you : playerName(view, id)}
    </span>
  );
}

/** Cards as little coloured chips: the resource's glyph and how many. */
function Cards({ cards, empty }: { cards: HarvestCards | null | undefined; empty?: string }) {
  const list = HARVEST_RESOURCES.filter((r) => (cards?.[r] ?? 0) > 0);
  if (list.length === 0) return <span className="muted small">{empty ?? "—"}</span>;
  return (
    <span className="hv-cards" aria-label={list.map((r) => S.harvest.cardsText(cards![r]!, S.harvest.resources[r])).join(", ")}>
      {list.map((r) => (
        <span key={r} className="hv-chip" style={{ background: theme.resource[r].colour, color: theme.resource[r].ink }}>
          <span aria-hidden="true">{theme.resource[r].glyph}</span>
          {cards![r]}
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ what is going on */

const nameIn = (view: RoomView, id: PlayerId | null): string => (id === view.you ? "You" : playerName(view, id));

export function eventLine(view: RoomView, e: HarvestEvent | null): string | null {
  if (!e) return null;
  const by = nameIn(view, e.by);
  const other = nameIn(view, e.other);
  switch (e.kind) {
    case "roll":
      return S.harvest.rolled(by, (e.dice?.[0] ?? 0) + (e.dice?.[1] ?? 0));
    case "build":
      return S.harvest.built(by, S.harvest.pieces[e.piece ?? "road"]);
    case "buy":
      return S.harvest.bought(by);
    case "play":
      return S.harvest.played(by, S.harvest.devNames[e.card ?? "knight"]);
    case "steal":
      return S.harvest.stole(by, other);
    case "robber":
      return S.harvest.robber(by);
    case "trade":
      return S.harvest.traded(by, other);
    case "bank":
      return S.harvest.banked(by);
    case "discard":
      return S.harvest.discarded(by, e.count ?? 0);
    case "monopoly":
      return S.harvest.monopolised(by, e.count ?? 0, S.harvest.resources[e.resource ?? "wood"]);
    case "longestRoad":
      return S.harvest.tookLongest(by, e.count ?? 0);
    case "largestArmy":
      return S.harvest.tookArmy(by, e.count ?? 0);
    case "win":
      return S.harvest.wins(by, e.count ?? 0);
    case "turn":
      return S.harvest.turnStarts(by);
    case "produce":
      return S.harvest.collected(by);
  }
}

const TONES: Partial<Record<HarvestEvent["kind"], FlashTone>> = { steal: "bad", discard: "bad", build: "good", longestRoad: "good", largestArmy: "good", win: "good", trade: "good" };
const ICONS: Partial<Record<HarvestEvent["kind"], string>> = { roll: "🎲", steal: "✋", build: "🔨", longestRoad: "🛤️", largestArmy: "⚔️", win: "🏆", trade: "🤝", bank: "🏦", play: "🃏", buy: "🃏", monopoly: "🃏", discard: "✗", robber: "♟️" };

/** What the table is waiting on, from this device's point of view. */
function statusLine(view: RoomView, b: Board): string {
  const me = view.you;
  const turn = b.turn === me;
  const them = playerName(view, b.turn);
  switch (b.stage) {
    case "over":
      return b.winner ? (b.winner === me ? S.harvest.youWon : S.harvest.winner(playerName(view, b.winner))) : S.harvest.noWinner;
    case "setupSettlement":
      return turn ? S.harvest.yourSettlement(b.buildings.some((x) => x.owner === me)) : S.harvest.placing(them);
    case "setupRoad":
      return turn ? S.harvest.yourRoad : S.harvest.placing(them);
    case "roll":
      return turn ? S.harvest.yourRoll : S.harvest.theirTurn(them);
    case "discard": {
      const owe = b.players.find((p) => p.id === me)?.discard ?? 0;
      return owe > 0 ? S.harvest.putBack(owe) : S.harvest.waitDiscards;
    }
    case "robber":
      return turn ? S.harvest.yourRobber : S.harvest.theirTurn(them);
    case "main":
      return turn ? (b.freeRoads > 0 ? S.harvest.freeRoads(b.freeRoads) : S.harvest.yourMain) : S.harvest.theirTurn(them);
    case "special":
      return b.special === me ? S.harvest.yourSpecial : S.harvest.theirSpecial(playerName(view, b.special));
  }
}

const label = (b: Board): string => (b.turnNo === 0 ? S.harvest.settingUp : S.harvest.turnOf(b.turnNo));

function Dice({ dice, big }: { dice: [number, number] | null; big?: boolean }) {
  if (!dice) return null;
  return (
    <span className={`hv-dice${big ? " big" : ""}`} role="img" aria-label={S.harvest.dice(dice[0], dice[1])}>
      {dice.map((d, i) => (
        <span key={i} className={`hv-die${dice[0] + dice[1] === 7 ? " seven" : ""}`}>
          {d}
        </span>
      ))}
    </span>
  );
}

/** Everyone's public numbers: points, cards in hand, development cards, knights, road length, and the two bonus cards. */
function Players({ view, b, big }: { view: RoomView; b: Board; big?: boolean }) {
  return (
    <ul className={`hv-players${big ? " big" : ""}`} aria-label={S.harvest.playersTitle}>
      {b.players.map((p) => {
        const c = seatColour(p.colour);
        const now = b.stage === "special" ? b.special === p.id : b.turn === p.id;
        return (
          <li key={p.id} className={`hv-player${now && b.stage !== "over" ? " now" : ""}${b.winner === p.id ? " won" : ""}`} style={{ borderColor: now ? c.fill : undefined }}>
            <span className="hv-swatch" style={{ background: c.fill, borderColor: c.edge }} aria-hidden="true" />
            <span className="hv-pname">
              <strong>{playerName(view, p.id)}</strong>
              <span className="hv-stats muted">
                {S.harvest.cards(p.cards)} · {S.harvest.devCount(p.devCards)} · {S.harvest.knights(p.knights)} · {S.harvest.road(p.road)}
                {p.hidden ? ` · ${S.harvest.hidden(p.hidden)}` : ""}
              </span>
              {b.longestRoad === p.id || b.largestArmy === p.id ? (
                <span className="hv-badges">
                  {b.longestRoad === p.id ? <span className="hv-badge">🛤️ {S.harvest.longest}</span> : null}
                  {b.largestArmy === p.id ? <span className="hv-badge">⚔️ {S.harvest.army}</span> : null}
                </span>
              ) : null}
            </span>
            <span className="hv-points">
              <strong>{p.id === view.you && b.myPoints !== null ? b.myPoints : p.points}</strong>
              <span className="muted small">{S.harvest.pts(p.points).replace(/^\d+ /, "")}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Log({ view, b, n }: { view: RoomView; b: Board; n: number }) {
  const lines = b.log.filter((e) => e.kind !== "turn").slice(-n).reverse();
  if (lines.length === 0) return null;
  return (
    <section className="hv-log" aria-label={S.harvest.logTitle}>
      <h2 className="lbl">{S.harvest.logTitle}</h2>
      <ul>
        {lines.map((e) => (
          <li key={e.id}>
            <span aria-hidden="true">{ICONS[e.kind] ?? "•"}</span> {eventLine(view, e)}
            {e.kind === "trade" || e.kind === "bank" ? (
              <>
                {" "}
                <Cards cards={e.give} /> ⇄ <Cards cards={e.want} />
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ picking cards */

/** A row of − n + for each resource. */
function Steppers({ value, onChange, max, label }: { value: HarvestCards; onChange: (c: HarvestCards) => void; max: (r: HarvestResource) => number; label: string }) {
  return (
    <div className="hv-steppers" role="group" aria-label={label}>
      <span className="lbl">{label}</span>
      <div className="hv-step-row">
        {HARVEST_RESOURCES.map((r) => {
          const n = value[r] ?? 0;
          const name = S.harvest.resources[r];
          return (
            <span key={r} className="hv-step" style={{ borderColor: theme.resource[r].colour }}>
              <button type="button" className="hv-step-btn" aria-label={`${label}: ${S.harvest.more(name)}`} disabled={n >= max(r)} onClick={() => onChange({ ...value, [r]: n + 1 })}>
                <span aria-hidden="true">{theme.resource[r].glyph}</span>
                <strong>{n}</strong>
              </button>
              <button type="button" className="hv-step-less" aria-label={`${label}: ${S.harvest.less(name)}`} disabled={n <= 0} onClick={() => onChange({ ...value, [r]: n - 1 })}>
                −
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

const clean = (c: HarvestCards): HarvestCards => Object.fromEntries(HARVEST_RESOURCES.filter((r) => (c[r] ?? 0) > 0).map((r) => [r, c[r]!]));
const overlap = (a: HarvestCards, b: HarvestCards): boolean => HARVEST_RESOURCES.some((r) => (a[r] ?? 0) > 0 && (b[r] ?? 0) > 0);

/* ------------------------------------------------------------------ the phone */

type Tab = "build" | "trade" | "bank" | "cards";

function BuildMenu({ b, mode, onMode, onBuy, special }: { b: Board; mode: BoardMode | null; onMode: (m: BoardMode | null) => void; onBuy: () => void; special: boolean }) {
  const m = b.moves!;
  const items: { key: HarvestBuy; spots: number }[] = [
    { key: "road", spots: m.roads.length },
    { key: "settlement", spots: m.settlements.length },
    { key: "city", spots: m.cities.length },
    { key: "dev", spots: m.canBuy ? 1 : 0 },
  ];
  return (
    <div className="hv-build" role="group" aria-label={S.harvest.buildTitle}>
      {items.map(({ key, spots }) => {
        const pay = has(b.hand, HARVEST_COSTS[key]) || (key === "road" && b.freeRoads > 0 && !special);
        const on = mode === key;
        return (
          <button
            key={key}
            type="button"
            className={`hv-build-btn${on ? " on" : ""}`}
            aria-pressed={key === "dev" ? undefined : on}
            disabled={!pay || spots === 0}
            onClick={() => (key === "dev" ? onBuy() : onMode(on ? null : key))}
          >
            <span className="hv-build-name">{key === "dev" ? S.harvest.buyDev : S.harvest.pieces[key]}</span>
            <Cards cards={HARVEST_COSTS[key]} />
            {pay && spots === 0 && key !== "dev" ? <span className="muted small">{S.harvest.nowhere}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function OfferPanel({ view, b, room }: { view: RoomView; b: Board; room: UseRoom }) {
  const [give, setGive] = useState<HarvestCards>({});
  const [want, setWant] = useState<HarvestCards>({});
  const o = b.offer;
  if (o) {
    return (
      <div className="hv-panel">
        <p className="lbl">{S.harvest.yourOffer}</p>
        <p className="hv-terms">
          {S.harvest.youGive} <Cards cards={o.give} /> · {S.harvest.youGet} <Cards cards={o.want} />
        </p>
        {o.answers.length === 0 ? <p className="muted small">{S.harvest.noAnswers}</p> : null}
        <ul className="hv-answers">
          {o.answers.map((a) => (
            <li key={a.player}>
              <Who b={b} view={view} id={a.player} />
              <span className="grow muted small">
                {a.answer === "accept" ? S.harvest.accepted : a.answer === "decline" ? S.harvest.declined : null}
                {a.answer === "counter" ? (
                  <>
                    {S.harvest.countered}: {S.harvest.youGive} <Cards cards={a.give} /> · {S.harvest.youGet} <Cards cards={a.want} />
                  </>
                ) : null}
              </span>
              {a.answer !== "decline" ? (
                <button type="button" className="btn primary hv-small-btn" disabled={!has(b.hand, a.answer === "counter" ? a.give! : o.give)} onClick={() => room.harvest({ type: "harvestTrade", offer: o.id, with: a.player })}>
                  {S.harvest.tradeWith(playerName(view, a.player))}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        <button type="button" className="btn ghost" onClick={() => room.harvest({ type: "harvestCancelOffer" })}>
          {S.harvest.takeBack}
        </button>
      </div>
    );
  }
  const ok = count(give) > 0 && count(want) > 0 && !overlap(give, want) && has(b.hand, give);
  return (
    <div className="hv-panel">
      <p className="lbl">{S.harvest.offerTitle}</p>
      <Steppers label={S.harvest.youGive} value={give} onChange={setGive} max={(r) => b.hand?.[r] ?? 0} />
      <Steppers label={S.harvest.youGet} value={want} onChange={setWant} max={() => 9} />
      <button
        type="button"
        className="btn primary"
        disabled={!ok}
        onClick={() => {
          room.harvest({ type: "harvestOffer", give: clean(give), want: clean(want) });
          setGive({});
          setWant({});
        }}
      >
        {S.harvest.postOffer}
      </button>
    </div>
  );
}

function BankPanel({ b, room }: { b: Board; room: UseRoom }) {
  const [give, setGive] = useState<HarvestResource | null>(null);
  const [want, setWant] = useState<HarvestResource | null>(null);
  const rates = b.moves!.rates;
  const can = give !== null && want !== null && give !== want && (b.hand?.[give] ?? 0) >= rates[give] && (b.bank[want] ?? 0) > 0;
  return (
    <div className="hv-panel">
      <p className="lbl">{S.harvest.bankTitle}</p>
      <p className="muted small">{S.harvest.bankHint}</p>
      <div className="hv-pick-row" role="radiogroup" aria-label={S.harvest.youGive}>
        <span className="lbl">{S.harvest.youGive}</span>
        {HARVEST_RESOURCES.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={give === r} aria-label={`${S.harvest.youGive}: ${S.harvest.resources[r]}`} className={`hv-res${give === r ? " on" : ""}`} style={{ background: theme.resource[r].colour, color: theme.resource[r].ink }} disabled={(b.hand?.[r] ?? 0) < rates[r]} onClick={() => setGive(r)}>
            <span aria-hidden="true">{theme.resource[r].glyph}</span>
            {rates[r]}:1
          </button>
        ))}
      </div>
      <div className="hv-pick-row" role="radiogroup" aria-label={S.harvest.youGet}>
        <span className="lbl">{S.harvest.youGet}</span>
        {HARVEST_RESOURCES.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={want === r} aria-label={`${S.harvest.youGet}: ${S.harvest.resources[r]}`} className={`hv-res${want === r ? " on" : ""}`} style={{ background: theme.resource[r].colour, color: theme.resource[r].ink }} disabled={r === give || (b.bank[r] ?? 0) === 0} onClick={() => setWant(r)}>
            <span aria-hidden="true">{theme.resource[r].glyph}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn primary"
        disabled={!can}
        onClick={() => {
          if (give && want) room.harvest({ type: "harvestBank", give, want });
          setGive(null);
          setWant(null);
        }}
      >
        {give && want && can ? S.harvest.bankGive(rates[give], S.harvest.resources[give], S.harvest.resources[want]) : S.harvest.bankPick}
      </button>
    </div>
  );
}

function DevPanel({ b, room }: { b: Board; room: UseRoom }) {
  const [card, setCard] = useState<HarvestDev | null>(null);
  const [picks, setPicks] = useState<HarvestResource[]>([]);
  const dev = b.dev ?? [];
  const play = b.moves?.play ?? [];
  if (dev.length === 0) return <p className="muted small center-text">{S.harvest.noCards}</p>;
  const need = card === "plenty" ? 2 : card === "monopoly" ? 1 : 0;
  const send = (c: HarvestDev, resources: HarvestResource[]): void => {
    if (c === "point") return;
    room.harvest({ type: "harvestPlay", card: c, resources });
    setCard(null);
    setPicks([]);
  };
  return (
    <div className="hv-panel">
      <ul className="hv-devs">
        {HARVEST_DEV_CARDS.filter((c) => dev.some((d) => d.card === c)).map((c) => {
          const mine = dev.filter((d) => d.card === c);
          const fresh = mine.every((d) => d.fresh);
          return (
            <li key={c}>
              <span className="grow">
                <strong>
                  {S.harvest.devNames[c]} {mine.length > 1 ? `×${mine.length}` : ""}
                </strong>
                <span className="muted small block">{fresh && c !== "point" ? S.harvest.fresh : S.harvest.devHints[c]}</span>
              </span>
              {play.includes(c) ? (
                <button type="button" className="btn primary hv-small-btn" onClick={() => (c === "plenty" || c === "monopoly" ? (setCard(c), setPicks([])) : send(c, []))}>
                  {S.harvest.play}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {card && need > 0 ? (
        <div className="hv-pick-row" role="group" aria-label={need === 2 ? S.harvest.pick2 : S.harvest.pick1}>
          <span className="lbl">{need === 2 ? S.harvest.pick2 : S.harvest.pick1}</span>
          {HARVEST_RESOURCES.map((r) => (
            <button key={r} type="button" className="hv-res" style={{ background: theme.resource[r].colour, color: theme.resource[r].ink }} aria-label={S.harvest.resources[r]} onClick={() => {
              const next = [...picks, r];
              if (next.length >= need) send(card, next.slice(0, need));
              else setPicks(next);
            }}>
              <span aria-hidden="true">{theme.resource[r].glyph}</span>
              {picks.filter((x) => x === r).length || ""}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Someone else's offer: accept it, turn it down, or counter it. */
function AnswerPanel({ view, b, room }: { view: RoomView; b: Board; room: UseRoom }) {
  const o = b.offer!;
  const [countering, setCountering] = useState(false);
  const [give, setGive] = useState<HarvestCards>({});
  const [get, setGet] = useState<HarvestCards>({});
  const mine = o.answers.find((a) => a.player === view.you);
  // The offer is written from the active player's side: what they give, this player gets.
  return (
    <div className="hv-panel hv-incoming" aria-live="polite">
      <p className="lbl">{S.harvest.theyOffer(playerName(view, b.turn))}</p>
      <p className="hv-terms">
        {S.harvest.youGet} <Cards cards={o.give} /> · {S.harvest.youGive} <Cards cards={o.want} />
      </p>
      {mine ? <p className="muted small">{S.harvest.yourAnswer(mine.answer)}</p> : null}
      {countering ? (
        <>
          <Steppers label={S.harvest.youGive} value={give} onChange={setGive} max={(r) => b.hand?.[r] ?? 0} />
          <Steppers label={S.harvest.youGet} value={get} onChange={setGet} max={() => 9} />
          <div className="hv-row">
            <button type="button" className="btn ghost" onClick={() => setCountering(false)}>
              {S.harvest.cancel}
            </button>
            <button
              type="button"
              className="btn primary grow"
              disabled={count(give) === 0 || count(get) === 0 || overlap(give, get) || !has(b.hand, give)}
              onClick={() => {
                room.harvest({ type: "harvestAnswer", offer: o.id, answer: "counter", give: clean(get), want: clean(give) });
                setCountering(false);
              }}
            >
              {S.harvest.sendCounter}
            </button>
          </div>
        </>
      ) : (
        <div className="hv-row three">
          <button type="button" className="btn primary" disabled={!has(b.hand, o.want) || mine?.answer === "accept"} onClick={() => room.harvest({ type: "harvestAnswer", offer: o.id, answer: "accept" })}>
            {S.harvest.accept}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setGive(o.want);
              setGet(o.give);
              setCountering(true);
            }}
          >
            {S.harvest.counter}
          </button>
          <button type="button" className="btn ghost" disabled={mine?.answer === "decline"} onClick={() => room.harvest({ type: "harvestAnswer", offer: o.id, answer: "decline" })}>
            {S.harvest.decline}
          </button>
        </div>
      )}
    </div>
  );
}

function DiscardPanel({ b, room, owe }: { b: Board; room: UseRoom; owe: number }) {
  const [cards, setCards] = useState<HarvestCards>({});
  const n = count(cards);
  return (
    <div className="hv-panel">
      <Steppers label={S.harvest.putBack(owe)} value={cards} onChange={setCards} max={(r) => (n >= owe ? (cards[r] ?? 0) : (b.hand?.[r] ?? 0))} />
      <button type="button" className="btn primary" disabled={n !== owe} onClick={() => room.harvest({ type: "harvestDiscard", cards: clean(cards) })}>
        {S.harvest.putBack(owe)}
      </button>
    </div>
  );
}

const playAgainLine = (view: RoomView): string => (screenHosts(view) ? S.game.waitScreenPlayAgain : S.game.waitPlayAgain(hostOf(view)?.name ?? S.game.hiddenAuthor));

export function HarvestScreen({ room, onLeave }: { room: UseRoom; onLeave: () => void }) {
  const { view } = room;
  const b = view.harvest?.board;
  const [chosen, setChosen] = useState<BoardMode | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("build");
  // Whatever changes on the table clears a half-made choice.
  const stamp = b ? `${b.stage}-${b.turnNo}-${b.special ?? ""}-${b.freeRoads}-${b.buildings.length}-${b.roads.length}` : "";
  useEffect(() => {
    setPicked(null);
    setChosen(null);
  }, [stamp]);
  if (!b) return <main className="page game" />;
  const me = view.you;
  const seat = b.players.find((p) => p.id === me) ?? null;
  const m = b.moves;
  const myTurn = b.turn === me && b.stage !== "over";
  const builder = (b.stage === "main" && myTurn) || (b.stage === "special" && b.special === me);
  const auto: BoardMode | null =
    !m ? null : b.stage === "setupSettlement" && myTurn ? "settlement" : b.stage === "setupRoad" && myTurn ? "road" : b.stage === "robber" && myTurn ? "robber" : b.stage === "main" && myTurn && b.freeRoads > 0 && !chosen ? "road" : null;
  const mode = auto ?? (builder ? chosen : null);
  const spots = !m || !mode ? [] : mode === "settlement" ? m.settlements : mode === "city" ? m.cities : mode === "road" ? m.roads : m.robber;
  const owe = seat?.discard ?? 0;

  // The robber: the players next to the picked hex who have cards.
  const victims =
    mode === "robber" && picked !== null
      ? b.players
          .filter((p) => p.id !== me && p.cards > 0)
          .map((p) => p.id)
          .filter((id) => b.buildings.some((bd) => bd.owner === id && hexCorners(b, picked).includes(bd.vertex)))
      : [];
  const place = (): void => {
    if (picked === null || !mode) return;
    if (mode === "robber") return;
    room.harvest({ type: "harvestBuild", piece: mode, at: picked });
    setPicked(null);
    setChosen(null);
  };
  const hint = mode === "robber" ? S.harvest.tapHex : mode === "road" ? S.harvest.tapEdge : mode ? S.harvest.tapCorner : null;
  const pieceName = mode && mode !== "robber" ? S.harvest.pieces[mode] : "";

  return (
    <main className="page game hv-page">
      <GameHeader label={label(b)} title={statusLine(view, b)} serverNow={room.serverNow} />
      {seat ? (
        <section className="hv-hand" aria-label={S.harvest.handTitle}>
          <Cards cards={b.hand} empty={S.harvest.noCards} />
          <span className="hv-mypoints">
            <strong>{b.myPoints ?? seat.points}</strong> {S.harvest.pts(b.myPoints ?? seat.points).replace(/^\d+ /, "")}
          </span>
        </section>
      ) : null}
      <p className="muted small hv-last" role="status">
        <Dice dice={b.dice} /> {eventLine(view, b.last)}
      </p>
      <HarvestBoard b={b} theme={theme} mode={mode} spots={spots} picked={picked} onPick={setPicked} />
      {mode ? (
        <div className="hv-place" aria-live="polite">
          {picked === null ? (
            <p className="muted small center-text">
              {hint} {b.stage === "setupSettlement" && b.buildings.some((x) => x.owner === me) ? S.harvest.secondPays : ""}
            </p>
          ) : mode === "robber" ? (
            <div className="hv-row wrap">
              {victims.length === 0 ? (
                <>
                  <p className="muted small grow">{S.harvest.nobodyThere}</p>
                  <button type="button" className="btn primary" onClick={() => room.harvest({ type: "harvestRobber", hex: picked, victim: null })}>
                    {S.harvest.moveHere}
                  </button>
                </>
              ) : (
                victims.map((v) => (
                  <button key={v} type="button" className="btn primary" onClick={() => room.harvest({ type: "harvestRobber", hex: picked, victim: v })}>
                    {S.harvest.takeFrom(playerName(view, v))}
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="hv-row">
              <button type="button" className="btn ghost" onClick={() => setPicked(null)}>
                {S.harvest.cancel}
              </button>
              <button type="button" className="btn primary grow" onClick={place}>
                {b.stage.startsWith("setup") ? S.harvest.placeHere(pieceName) : S.harvest.buildHere(pieceName)}
              </button>
            </div>
          )}
        </div>
      ) : null}

      {b.stage === "roll" && myTurn && m ? (
        <div className="hv-row">
          <button type="button" className="btn primary big grow" onClick={() => room.harvest({ type: "harvestRoll" })}>
            🎲 {S.harvest.roll}
          </button>
          {m.play.includes("knight") ? (
            <button type="button" className="btn ghost" onClick={() => room.harvest({ type: "harvestPlay", card: "knight", resources: [] })}>
              {S.harvest.playKnight}
            </button>
          ) : null}
        </div>
      ) : null}
      {b.stage === "discard" && owe > 0 ? <DiscardPanel key={`d${b.turnNo}`} b={b} room={room} owe={owe} /> : null}

      {builder && m ? (
        <section className="hv-turn">
          {b.stage === "main" ? (
            <div className="segmented hv-tabs" role="tablist">
              {(["build", "trade", "bank", "cards"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} className="seg-opt" onClick={() => setTab(t)}>
                  {S.harvest.tabs[t]}
                  {t === "trade" && b.offer && b.offer.answers.some((a) => a.answer !== "decline") ? " •" : ""}
                </button>
              ))}
            </div>
          ) : (
            <p className="muted small">{S.harvest.noTradeSpecial}</p>
          )}
          {tab === "build" || b.stage === "special" ? (
            <BuildMenu b={b} mode={chosen} onMode={(x) => (setChosen(x), setPicked(null))} onBuy={() => room.harvest({ type: "harvestBuyDev" })} special={b.stage === "special"} />
          ) : tab === "trade" ? (
            <OfferPanel view={view} b={b} room={room} />
          ) : tab === "bank" ? (
            <BankPanel b={b} room={room} />
          ) : (
            <DevPanel b={b} room={room} />
          )}
          <button type="button" className="btn ghost big" disabled={!m.canEnd} onClick={() => room.harvest({ type: "harvestEnd" })}>
            {b.stage === "special" ? S.harvest.doneBuilding : S.harvest.endTurn}
          </button>
        </section>
      ) : null}

      {!myTurn && b.stage === "main" && b.offer && seat ? <AnswerPanel key={b.offer.id} view={view} b={b} room={room} /> : null}
      {seat && !builder && (b.dev?.length ?? 0) > 0 && b.stage !== "over" ? (
        <details className="hv-mydev">
          <summary className="lbl">
            {S.harvest.devTitle} ({b.dev!.length})
          </summary>
          <DevPanel b={b} room={room} />
        </details>
      ) : null}

      <Players view={view} b={b} />
      <Log view={view} b={b} n={5} />
      {b.stage === "over" ? (
        <footer className="story-foot">
          <p className="muted small center-text">{S.harvest.scoringNote}</p>
          {isHost(view) ? (
            <button type="button" className="btn primary big" onClick={room.playAgain}>
              {S.game.playAgain}
            </button>
          ) : (
            <p className="waiting">{playAgainLine(view)}</p>
          )}
        </footer>
      ) : null}
      <PageFoot onLeave={onLeave} />
    </main>
  );
}

/** The corners of a hex, from the board's shape. */
const hexCorners = (b: Board, hex: number): number[] => harvestGeometry(b.size).hexes[hex]?.corners ?? [];

/* ------------------------------------------------------------------ the big screen */

export function BigHarvest({ view, onPlayAgain }: { view: RoomView; onPlayAgain: (() => void) | null }) {
  const b = view.harvest?.board;
  if (!b) return <main className="big-game" />;
  const flash = b.last && b.last.kind !== "turn" ? b.last : null;
  const o = b.offer;
  return (
    <main className="big-game hv-big">
      <header className="big-head">
        <span className="big-label">{label(b)}</span>
        <h1 className="hv-headline">{statusLine(view, b)}</h1>
        <Dice dice={b.dice} big />
        {b.stage === "over" ? (
          onPlayAgain ? (
            <button type="button" className="btn primary big-next" onClick={onPlayAgain}>
              {S.game.playAgain}
            </button>
          ) : (
            <span className="big-status muted">{playAgainLine(view)}</span>
          )
        ) : null}
      </header>
      <EventFlash id={flash?.id ?? null} text={eventLine(view, flash)} tone={(flash && TONES[flash.kind]) ?? "info"} {...(flash && ICONS[flash.kind] ? { icon: ICONS[flash.kind]! } : {})} />
      <div className="hv-big-body">
        <div className="hv-big-board">
          <HarvestBoard b={b} theme={theme} big />
        </div>
        <aside className="hv-side">
          {o ? (
            <section className="hv-panel hv-offer-big" aria-label={S.harvest.openOffer(playerName(view, b.turn))}>
              <p className="lbl">{S.harvest.openOffer(playerName(view, b.turn))}</p>
              <p className="hv-terms">
                {S.harvest.gives} <Cards cards={o.give} /> · {S.harvest.wants} <Cards cards={o.want} />
              </p>
              <ul className="hv-answers">
                {o.answers.map((a) => (
                  <li key={a.player}>
                    <Who b={b} view={view} id={a.player} />
                    <span className="muted">
                      {a.answer === "accept" ? S.harvest.accepted : a.answer === "decline" ? S.harvest.declined : S.harvest.countered}
                      {a.answer === "counter" ? (
                        <>
                          {" "}
                          <Cards cards={a.want} /> ⇄ <Cards cards={a.give} />
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <Players view={view} b={b} big />
          <Log view={view} b={b} n={4} />
          {b.stage === "over" ? <p className="muted small">{S.harvest.scoringNote}</p> : null}
          <RuleBookButton game="harvest" className="btn ghost big-rules" />
        </aside>
      </div>
    </main>
  );
}
