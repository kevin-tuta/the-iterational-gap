# Tile Towns — agreed design

A tile-laying game in the style of Carcassonne, with its own name and art. Agreed on 2026-11-07; built (game id `towns`).

## Players and pieces

- 2–5 players, each with 7 followers and 1 abbot in their own colour.
- Testing bots: they take the placement that scores the most right away and put a follower down when it pays.

## Tiles

- The standard 72 base tiles (24 kinds; see the counts below). Always all 72, no short game.
- The river, on by default (the host can turn it off): 12 tiles. The spring starts the game in place of the
  start tile, the river tiles are drawn first in order of play, and the lake ends it. Then the 72 are shuffled in.
- With the river off, the game starts from the start tile (one of the 4 "city edge, straight road" tiles).
- A tile that fits nowhere is shown to everyone, put away, and the player draws again.

| Kind | Count | Tile |
| --- | --- | --- |
| A | 2 | Monastery with a road |
| B | 4 | Monastery |
| C | 1 | City on all four sides, pennant |
| D | 4 | City edge, straight road (one is the start tile) |
| E | 5 | City edge (1 with a garden) |
| F | 2 | City across the tile, pennant |
| G | 1 | City across the tile |
| H | 3 | Two city edges, opposite (1 with a garden) |
| I | 2 | Two city edges, adjacent |
| J | 3 | City edge, road bending right |
| K | 3 | City edge, road bending left |
| L | 3 | City edge, three roads |
| M | 2 | City corner, pennant |
| N | 3 | City corner (1 with a garden) |
| O | 2 | City corner, pennant, road bend |
| P | 3 | City corner, road bend |
| Q | 1 | Three-sided city, pennant |
| R | 3 | Three-sided city |
| S | 2 | Three-sided city, pennant, road |
| T | 1 | Three-sided city, road |
| U | 8 | Straight road (2 with a garden) |
| V | 9 | Road bend (2 with a garden) |
| W | 4 | Three roads |
| X | 1 | Crossroads |

River (our own mix, close to the official one): spring, 2 straight, 2 bends, a bridge, a bend with a road, a city
on both banks, a bend with a city corner, a monastery with a road, a city on one bank, and the lake.

Gardens: placed on 7 field tiles as above (our proposal; the newer edition has gardens, but we couldn't confirm
which tiles).

## A turn

1. The player's phone shows the drawn tile; every spot where it fits glows on the map.
2. They tap a spot and the tile goes there, turned a way that fits. Round buttons above it turn it (to the next
   way that fits; a double-tap on the tile does the same) or lay it (a tick). Tapping another spot moves it.
3. Once laid, circles show on the tile where a follower (or the abbot, on a monastery or garden) can go. Tapping one
   shows the piece there; a tick (or tapping the circle again) confirms it. A bar below offers "No follower" and,
   when the abbot is out, taking it back. An undo button picks the tile up again. Nothing is sent until then.
4. Finished features score at once (with an event banner) and their followers go home.

Moving the map: drag with one finger or the mouse, pinch with two fingers. On a laptop a two-finger slide on the
trackpad pans, and a pinch zooms the map wherever the pointer is (the page itself never zooms).

No turn timer.

## Scoring

- Road, finished: 1 point a tile. City, finished: 2 a tile and 2 a pennant. Monastery or garden, finished:
  9 (its own tile and the 8 around it).
- Shared features score for whoever has the most followers there; a tie scores for everyone tied.
- The abbot can't go on roads, cities or fields. Instead of placing a tile's follower, a player may take their
  abbot back and score its monastery or garden as it stands (1 point for its tile plus 1 for each tile around it).
- End of game: unfinished roads 1 a tile, cities 1 a tile and 1 a pennant, monasteries and gardens 1 for
  themselves and 1 for each tile around them.
- Farmers (always on): each field scores 3 points for every finished city it touches, for whoever has the most
  farmers in it.

## Screens

- The map fills the screen, on the big screen and the phones. Once it is over 60 tiles the view follows the newest
  ones; the fit button shows all of it.
- A card in the top corner: whose turn it is, your followers, abbot and tiles in hand, and the tiles left in the pile
  (no breakdown by kind, as in the board game). Tapping it opens tabs: the scores, the last turn, and a menu (rule
  book, full screen, leave).
- Phones: on your turn your tile (or your hand) along the bottom, and the legal spots glowing on the map; otherwise
  whose turn it is, and your own hand to plan with. The big screen shows the drawn tile, or that the player is
  choosing from their hand.
- Rule book: the full tile list with counts, like the other games' rule books.

## Art themes

Tiles are data (what's on each edge, pennants, monastery, garden, river, which parts connect); the rules only read
that data. A theme is a separate drawing module with one function per feature: field, city (fill and walls), road,
river, spring, lake, monastery, garden, pennant and crossroads. Walls are drawn only where a city meets a field,
never along a tile edge where the city carries on. The host picks the theme in the game options.

- Painted countryside (the default): mown fields with trees, stone walls, red-tiled roofs, dirt roads.
- Aerial patchwork: the land from above; crop fields at different angles with hedgerows, packed rooftops.
- Children's scribbles: crayon on cream paper, wobbly outlines, colouring over the lines.

Classic and Da Vinci were retired; a room saved with either loads with the painted countryside.

**Seamless ground.** The grass and the inside of cities are textures laid across the whole map (SVG patterns in
map units), not drawn in each tile, so they run on from tile to tile however the tiles are turned. A tile's
picture on the map has no ground of its own: just its roads, river, walls, houses, trees and buildings. On its own
(in a hand, on the options screen) a tile draws its own ground. `towns/geometry.ts` works out, per kind of tile,
which shape is which segment of the rules, each field's area (filling a fine grid between roads, rivers, cities
and buildings), and places for houses and trees.

**Colour shading.** The server sends who holds what (`claims`): every road, city, field, monastery and garden with
pieces on it and who has the most there, and every finished one with who scored it. The map paints a held city's
roofs and walls in that colour with flags on the walls, a road's surface, a field (with a fence inside its edges)
and a ring round a monastery or garden. Ties are striped in all the tied players' colours. Each player's latest tile
glows in their colour until they lay another (`latest`).

Gardens fill most of their side of the tile, so they show round an abbot standing in them.

Followers and the abbot change with the theme too; each player keeps their colour.

## As built

- Tile data (each kind's segments, the edge ports they own, where a piece stands, pennants, which cities a field
  touches) lives in `packages/protocol/src/towns.ts`, because both the rules (`packages/core/src/lib/towns/rules.ts`)
  and the client's art (`apps/client/src/towns/art.ts`) read it and the client may not import core.
- Each edge has three ports (the middle carries the road, city or river; the outer two are fields), so fields and
  farmers follow the board game. A port no segment owns is the river: nobody stands on it, and it splits fields.
- The river's 10 middle tiles are shuffled and drawn after the spring, then the lake. A river tile must continue the
  open end, and a bend may not turn the same way as the river's previous bend.
- River tile 9 is a city on one bank. It used to have a road along the river too, but that road ran into the next
  river tile's field and looked like a mistake, so it was taken off.
- A turn is one message: where the tile goes, turned how, and the piece move (none, a follower, the abbot, or taking
  the abbot back). The server sends every legal place with the segments a follower or the abbot could take there.
- A player who leaves takes their pieces off the map; with fewer than 2 players the game ends and scores as it stands.

## More tiles and hands

- The host picks how many sets of the 72 base tiles to play with: 1, 2, 3, 5 or 10 (not a mode: it's the host's,
  like a round count). The river stays one river. Followers grow more slowly than the tiles so running out still
  matters: 7, 10, 14, 20, 28.
- Hands are a mode (off by default). The river is drawn one tile at a time as usual; once the lake is laid everyone
  is dealt 5 tiles, sent only to their own phone. A turn is the same message with the tile named; the player then
  draws one. At the start of a player's turn, held tiles that fit nowhere are put away and replaced from the pile
  (just put away once it is empty). With the pile empty the hands are played out, passing over anyone with none
  left; the game ends when every hand is empty. A player who leaves puts their hand back under the pile.
- So a 10x game stays quick, the map's roads, cities and fields are worked out once a turn (`MapIndex`): a tile
  laid next to the map joins the features its edges touch, so where a follower may go comes from that without
  working each feature out again for every place the tile fits. Trying a tile shares the map's lookups
  (`Grid.with`). Timed: a 5-player 10x game with hands plays through at well under 50 ms a turn.

## Power pieces

A mode (off by default). Everyone starts with a mason; scoring a finished city with a pennant earns a random power
(mason, bridge, saboteur, watchtower). One power goes with each tile laid, in the same `townsPlace` message.

- **Mason:** the tile may go in any empty cell next to the map (not a river tile). A side that doesn't match closes
  what runs into it: the rules already treat a road or city that meets something else as ended, so nothing new is
  needed for that, but laying the tile also scores neighbouring roads and cities a mismatched side finished. Or the
  mason repairs a breach instead (`repair`), and the city scores if that finished it.
- **Saboteur:** placed like a mason, but only where at least one city side meets a side of the tile that isn't city
  and that city has no watchtower. Those city sides are breached before the tile is laid: a breached side counts as
  open, so the city can't be finished until it is repaired.
- **Bridge:** on a tile already laid whose two opposite middle ports are field, with a road on each neighbour facing
  them. A road reaching that tile along the bridge's axis carries on to the tile beyond.
- **Watchtower:** on an unfinished city the player holds (most followers, ties included); saboteurs can't breach it.

Breaches, bridges and towers are `effects`, sent with the state. The places a tile could go with a mason or
saboteur can number in the thousands on a big map, so a phone asks for them (`townsPowerAsk`) only when the player
readies the power. Bridge and watchtower places come with the state for the player whose turn it is, if they have
one. The map draws new stonework at mismatched city sides, a stone at a road that ends at one, rubble and a red
crack at a breach, a plank bridge with the builder's colour, and a tower flying the owner's flag.

Bots repair a breach in a city they hold, breach a city of three tiles or more someone else holds, use a mason when
laying anywhere is worth five points more than the best fitting place, guard a city of three tiles or more, and bridge
a road they hold.

## City gates

A mode, on by default. The base tiles cover 17 of the 24 ways (up to turning) a tile's four sides can be city,
road or field; the 7 missing ones all have a road meeting a city. One gate tile fills each:

| Tile | Sides (clockwise from the top) |
|---|---|
| `gt1`, `gt2` | city, road, field, field and its mirror: a road from the side bends up to the gate |
| `gt3` | city, field, road, field: a road straight up to the gate |
| `gt4` | city, road, city, road: a road between two towns (two separate cities) |
| `gt5` | city, road, city, field: a road round to the far town's gate |
| `gt6`, `gt7` | city, city, road, field and its mirror: a corner town with a road up to its gate |

A gate needs no new rule: a road segment with one port ends on its tile, as on the monastery-with-road tile, so a road
from a gate to another gate or a village is finished, and the road and the city stay separate features. One set of
gates goes in with each set of base tiles. In bot games they cut the tiles put away for fitting nowhere.

