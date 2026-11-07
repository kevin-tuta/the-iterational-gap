# Hex Harvest — agreed design

A trading and building game in the style of Catan, with its own name and art. Agreed on 2026-11-07, not built yet.
The name is a placeholder until we pick one.

## Players and length

- 3–6 players, first to 10 points. With 5–6 players the larger board is used, and between turns there is a
  special build phase: each other player, in order, may build or buy (no trading).
- Each player has 15 roads, 5 settlements and 4 cities.
- No turn timer.
- Testing bots: they build when they can, accept fair offers and refuse lopsided ones, and now and then post a
  1-for-1 offer. They aren't meant to play well.

## The board

- 19 land hexes (30 with 5–6 players): forest (wood), hills (brick), pasture (wool), fields (grain),
  mountains (ore) and desert, with number tokens and harbours (9, or 11 with 5–6 players).
- The host picks the layout in the game options:
  - Random and fair: land and numbers shuffled, with no 6 and 8 next to each other.
  - Beginner's layout: one fixed board, the same every game.

## Setup

Players place a settlement and a road each, in order, then a second settlement and road in reverse order (the
last player goes twice in a row). The second settlement gives one card for each hex around it.

## A turn

1. Roll the dice (or first play a knight). Every settlement next to a hex with that number gets 1 card, every city 2.
2. Trade:
   - Open offers: the player posts an offer ("2 wood for 1 brick"); the others tap Accept or send a counter, and
     the player picks whom to trade with. Only trades with the player whose turn it is.
   - The bank at 4:1, a 3:1 harbour, or a 2:1 harbour for its resource.
3. Build or buy, in any order and as often as they can pay:
   - Road: wood, brick. Settlement: wood, brick, wool, grain (2 apart from any other). City: 2 grain, 3 ore
     (replaces a settlement). Development card: wool, grain, ore.
4. Play at most one development card a turn (not one bought this turn; victory points can be shown any time).

## Rolling a 7

Anyone holding more than 7 cards discards half (rounded down). The player moves the robber to another hex, which
then produces nothing, and takes a random card from someone with a settlement or city next to it. Standard rules
apply from the first roll.

## Development cards

25 cards (34 with 5–6 players): 14 knights (20), 5 victory points (5), 2 road building (3), 2 year of plenty (3),
2 monopoly (3).

## Points

- Settlement 1, city 2, victory point card 1.
- Longest road: 2 points for the longest unbroken road of at least 5; it moves when someone builds longer.
- Largest army: 2 points for the most knights played, at least 3.
- Reaching 10 on your own turn wins.

## Screens

- Big screen: the board, the dice, whose turn it is, open offers, each player's points, cards in hand (count only),
  knights played and road length, with event banners for rolls, steals, building and the two bonus cards.
- Phones: your hand, what you can build (greyed when you can't pay), trade offers, and on your turn the board to
  place things on.

## Art

Classic only for now. The board is data, like Tile Towns' tiles, so themes can be added later in the same way.
