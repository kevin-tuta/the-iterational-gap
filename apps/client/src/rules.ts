import type { GameId } from "@dtg/protocol";

/**
 * The rule book: the rules as this app plays them, in our own words. It is what settles an argument at
 * the table, so every entry must match what the room actually does (see docs/DECISIONS.md, and update
 * both together). `house` marks where we differ from the tabletop game; `option` names a host setting
 * the rule depends on. `words` are extra search terms that don't appear in the text.
 */
export interface Rule {
  game: GameId;
  id: string;
  title: string;
  text: readonly string[];
  house?: string;
  option?: string;
  words?: string;
}

export const RULES: readonly Rule[] = [
  /* ------------------------------------------------------------------ Word Tiles */
  {
    game: "tiles",
    id: "tiles-goal",
    title: "The aim",
    text: [
      "Everyone builds their own crossword grid from their own letter tiles, all at the same time. There are no turns.",
      "The first player to fit every one of their tiles into one valid grid, once the bunch has run low, goes out and wins.",
    ],
    words: "objective win how to play bananagrams",
  },
  {
    game: "tiles",
    id: "tiles-start",
    title: "Starting tiles and the bunch",
    text: [
      "With up to 4 players everyone starts with 21 tiles; with 5 or 6 players, 15; with 7 or more, 11.",
      "The bunch (the tiles left to draw) starts with 12 tiles for each player. Letters come from standard 144-tile sets, using as many sets as the room needs.",
    ],
    house: "The tabletop game puts all 144 tiles in play, which makes a two-player game last about fifty peels. Here a game lasts about a dozen peels whatever the size of the room.",
    words: "hand deal how many letters distribution",
  },
  {
    game: "tiles",
    id: "tiles-grid",
    title: "What counts as a valid grid",
    text: [
      "Every run of two or more letters, reading across (left to right) and down (top to bottom), must be a word in the word list.",
      "All your tiles must join up into a single grid. Tiles touch along their sides; touching only at corners does not join them.",
      "Words cannot be read backwards or diagonally. A tile standing alone is not in a word.",
      "You may rearrange your grid as much as you like at any time.",
    ],
    words: "connected crossword diagonal backwards rearrange legal layout",
  },
  {
    game: "tiles",
    id: "tiles-words",
    title: "Which words are allowed",
    text: [
      "The room checks words against ENABLE, a public word list of about 169,000 words of 2 to 15 letters. A word is allowed if, and only if, it is on that list. Use Check a word in this rule book to settle it.",
      "Plurals and verb forms are on the list. Proper names, abbreviations, and words that need a hyphen or an apostrophe are not.",
      "A word the room doesn't know is marked on your board with a yellow border and a question mark, a moment after you place it.",
    ],
    house: "This is not the official Scrabble dictionary, which cannot be used without a licence. The two agree on most words, but some newer Scrabble words, such as QI and ZA, are not allowed here.",
    words: "dictionary valid spelling challenge dispute scrabble proper nouns names two-letter qi za",
  },
  {
    game: "tiles",
    id: "tiles-peel",
    title: "Peel",
    text: [
      "When every one of your tiles is on the board in a valid grid, press Peel. Every player, you included, then draws one tile from the bunch.",
      "The room checks your grid when you peel. If a tile is still off the board, the tiles don't all join up, or a run isn't a word, the peel is refused and nobody draws.",
    ],
    house: "In the tabletop game a peel is taken on trust and grids are only checked at the end, when a wrong one makes you a \"rotten banana\". Here every peel is checked, so nobody can go out on a grid that doesn't hold up.",
    words: "draw refused rotten banana check",
  },
  {
    game: "tiles",
    id: "tiles-dump",
    title: "Dump",
    text: [
      "At any time you can put one tile back in the bunch and draw three in its place. Select the tile, then press Dump.",
      "A dump needs at least three tiles in the bunch. Nobody else draws when you dump, and a dump cannot be undone.",
    ],
    words: "swap exchange trade return tile three",
  },
  {
    game: "tiles",
    id: "tiles-out",
    title: "Going out, and winning",
    text: [
      "Once the bunch holds fewer tiles than there are players, the next valid peel goes out (\"Bananas!\") and the game ends at once.",
      "In the plain game, the player who goes out wins. Everyone else is ranked by how few tiles they had left over: tiles off the board, apart from their main grid, or in a run that isn't a word.",
    ],
    words: "bananas end finish winner ranking last tiles",
  },
  {
    game: "tiles",
    id: "tiles-time",
    title: "The time limit",
    text: [
      "A game lasts at most 15 minutes. If nobody has gone out by then, the game ends and boards are judged as they stand.",
      "In the plain game nobody wins on time; players are ranked by tiles left over, fewest first.",
    ],
    house: "The tabletop game has no clock.",
    words: "timer clock timeout draw tie",
  },
  {
    game: "tiles",
    id: "tiles-ties",
    title: "Ties",
    text: [
      "In the plain game, players level on tiles left over are separated by who peeled more often.",
      "In Scrabble mode, players level on points are separated by who had fewer tiles left over.",
    ],
    words: "tie break draw equal level",
  },
  {
    game: "tiles",
    id: "tiles-scrabble",
    title: "Scrabble mode: scoring",
    text: [
      "Letters are worth: 1 point for A E I L N O R S T U; 2 for D G; 3 for B C M P; 4 for F H V W Y; 5 for K; 8 for J X; 10 for Q Z.",
      "A board is scored as it stands when the game ends. Every real word in your main grid scores the sum of its letters, so a letter that sits in two words counts in both.",
      "Tiles that are not in a real word in your main grid, and tiles still off the board, each cost their face value.",
      "Going out earns 25 points. The highest score wins, even if someone else went out.",
    ],
    house: "This is Word Tiles scored with letter values, not the board game Scrabble: everyone still builds their own grid at the same time, peels and dumps.",
    option: "Only when the host turns on Scrabble mode",
    words: "points values score letter worth bonus",
  },
  {
    game: "tiles",
    id: "tiles-premiums",
    title: "Scrabble mode: premium squares",
    text: [
      "Some squares are marked. DL doubles and TL triples the letter on it. DW doubles and TW triples every word that runs through it.",
      "A premium counts whenever a tile sits on it at the end of the game, however long the tile has been there. A word on two word premiums has both applied.",
      "The pattern is the same for every player and repeats every eight squares.",
    ],
    house: "In Scrabble a premium square counts only on the turn a tile is first played on it. Here there are no turns, so it counts for whatever is on it when the game ends.",
    option: "Only when the host turns on Scrabble mode",
    words: "double triple letter word bonus square multiplier power-up dl tl dw tw",
  },
  {
    game: "tiles",
    id: "tiles-red",
    title: "Red letters are not tiles",
    text: [
      "If you type a letter you hold no tile for, it appears as a flat red block so you can see the word you meant. It is not a tile: it is never part of your grid, it scores nothing, and it does not count towards a peel.",
      "A red letter is filled by itself as soon as a tile with that letter comes free: when you draw one, or when one goes back to your tiles from elsewhere on the board. Tap a red letter to remove it.",
      "Backspace treats a red letter as part of its word: taking a word apart from its end removes the red letters along with the tiles.",
    ],
    words: "phantom missing typing keyboard fill automatic auto",
  },
  {
    game: "tiles",
    id: "tiles-typing",
    title: "Typing over tiles",
    text: [
      "Tap a square or a tile and type: each letter goes down where the cursor is, and the cursor moves on. A tile already there with that very letter is kept. Any other tile there is replaced: it goes back to your tiles and the letter you typed takes its square.",
      "So a word can be changed by typing over it. With DUDS on the board, tap its D and type DUDES: the D, U and D stay, the E takes the place of the S, and the S goes on the end.",
      "A tap on a tile points the cursor along its word. Tap the tile again, or press Tab, to turn the cursor and build a new word off it instead.",
      "Backspace takes the last letter typed back and puts back what it replaced. Undo steps back through whole changes.",
    ],
    words: "replace overwrite swap change edit keyboard type over existing",
  },
  {
    game: "tiles",
    id: "tiles-select",
    title: "Picking several tiles at once",
    text: [
      "Drag a box over the board to pick every tile inside it: one row of a word, or a whole area. With a mouse, start the drag on an empty square. With a finger, or to start on a tile, turn on Select (the dashed square by the zoom buttons) first.",
      "Backspace, or To bank, sends all the picked tiles back to your tiles in one go. Red letters inside the box go too.",
      "Press Move and the arrow keys slide the picked tiles a square at a time; a tap on a square puts their top-left corner there. Dragging any one of them moves them all. They won't move onto tiles that aren't picked.",
      "Esc lets go of the picked tiles, and so does a tap elsewhere.",
    ],
    words: "select multiple group area row box drag marquee lasso move relocate arrows backspace delete",
  },
  {
    game: "tiles",
    id: "tiles-board",
    title: "The size of the board",
    text: [
      "In the plain game the board has no edge: it grows as your grid does, so there is always room to build further in every direction.",
      "In Scrabble mode the board is 32 squares by 32, so the premium squares are laid out the same for everyone.",
    ],
    option: "The board has edges only in Scrabble mode",
    words: "infinite endless edge room space limit big grow 32",
  },
  {
    game: "tiles",
    id: "tiles-shared",
    title: "Shared letters when moving or returning a word",
    text: [
      "When you move a whole word, send it back to your tiles, or take it apart with Backspace, any letter that another word also runs through stays where it is.",
    ],
    words: "intersect crossing bank move word undo",
  },
  {
    game: "tiles",
    id: "tiles-private",
    title: "What other players can see",
    text: [
      "During a game other players see only how many tiles you hold and how many you have placed (and your score in Scrabble mode), never your letters.",
      "If the host turns on Show boards on the big screen, the big screen shows everyone's board as they play. Every board is shown to everyone when the game ends.",
    ],
    words: "hidden secret peek look big screen show boards",
  },
  {
    game: "tiles",
    id: "tiles-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins while a game is running watches it and plays the next one.",
      "A player who leaves is out of that game. A player who only loses their connection keeps their tiles, still draws when someone peels, and gets their board back when they return.",
    ],
    words: "late disconnect reconnect quit refresh",
  },

  /* ------------------------------------------------------------------ Drawing Telephone */
  {
    game: "telephone",
    id: "tel-goal",
    title: "The aim",
    text: [
      "Each story starts with a written prompt. The next player draws it, the next guesses what the drawing shows, the next draws that guess, and so on. At the end every story is replayed for the room.",
      "Points come from the room's votes during the replay. The player with the most points wins.",
    ],
    words: "objective how to play gartic telestrations",
  },
  {
    game: "telephone",
    id: "tel-players",
    title: "Players and story length",
    text: [
      "At least 3 players are needed, and a room holds up to 30.",
      "The host sets 1 to 6 generations. A generation is one drawing and one guess, so a story has the prompt plus two steps per generation.",
      "Nobody works on the same story twice in a row. When a story has more steps than there are players, people will come back to it later.",
    ],
    words: "minimum maximum rounds generations length",
  },
  {
    game: "telephone",
    id: "tel-prompts",
    title: "Opening prompts",
    text: [
      "The host chooses whether players write the prompts, the game deals them from a pack, or players may do either (\"Surprise me\").",
      "A prompt left empty, or not sent in time, is replaced by one from the pack.",
    ],
    words: "write pack surprise curated blank",
  },
  {
    game: "telephone",
    id: "tel-timers",
    title: "Timers and handing in",
    text: [
      "Every round has a timer set by the host. At zero, whatever you have drawn or typed is handed in for you.",
      "A round ends early as soon as everyone has handed in. Once handed in, a drawing or a guess cannot be changed.",
    ],
    words: "deadline time out auto submit late finish early",
  },
  {
    game: "telephone",
    id: "tel-missing",
    title: "Players who drop out or join late",
    text: [
      "If you are disconnected when a round ends, your step is handed in blank. Miss two rounds in a row while disconnected and you are out of the game; the rest of your steps are skipped and left out of the stories.",
      "Someone who joins mid-game starts at the next guessing round by writing a prompt, which begins a new story.",
      "If you leave by mistake you can return to your seat, with your score, from the same device or by joining with the same name.",
    ],
    words: "disconnect leave rejoin late joiner blank skipped return",
  },
  {
    game: "telephone",
    id: "tel-reveal",
    title: "The reveal",
    text: [
      "Stories are replayed one step at a time, with the same step showing on every device. The host (or the big screen) moves it on; the player who started a story can move that story on too.",
      "Each step stays up for at least 5 seconds. Nobody is told who drew or wrote a step until the story has ended and its votes are counted.",
    ],
    words: "replay next pace anonymous author unmask who drew",
  },
  {
    game: "telephone",
    id: "tel-thumbs",
    title: "Thumbs",
    text: [
      "While a story plays, you can give any step a thumbs up (+1 point to whoever made it) or a thumbs down (−1). You get one thumb per step and can change it until the story ends.",
      "Votes are counted when the story ends. Votes on your own steps do not count.",
    ],
    option: "When voting is set to Thumbs or Thumbs + favourite",
    words: "vote like dislike reaction points score own",
  },
  {
    game: "telephone",
    id: "tel-match",
    title: "Matches",
    text: [
      "A guess that follows a drawing can be voted a Match: it got what the drawing was meant to show. The room judges, so different wording or a typo can still be a match.",
      "It is a match when more than half of the people who voted on that story say so. The drawer and the guesser do not get a say on their own pair.",
      "A match gives 2 points to the drawer and 2 to the guesser.",
    ],
    option: "When voting is set to Thumbs or Thumbs + favourite",
    words: "correct right guess majority judge same meaning",
  },
  {
    game: "telephone",
    id: "tel-favourite",
    title: "The favourite vote",
    text: [
      "If the host turns it on, everyone picks one favourite drawing or guess from the whole game after the last story. You cannot pick your own. Each pick is worth 2 points to whoever made it.",
    ],
    option: "When voting is set to Favourite only or Thumbs + favourite",
    words: "final vote best pick",
  },
  {
    game: "telephone",
    id: "tel-awards",
    title: "Scores, awards and ties",
    text: [
      "Scores run for one game and start again with the next.",
      "Awards go to the most thumbs up, the most thumbs down, the best artist and best guesser (most matches), and the crowd favourite.",
      "There is no tie-break: players level on points share the place, and players level for an award share it.",
    ],
    words: "winner ranking draw equal tie-break",
  },
  {
    game: "telephone",
    id: "tel-family",
    title: "Family mode",
    text: ["With family mode on, rude words are filtered out of names, prompts, guesses and comments."],
    option: "When the host turns on Family mode",
    words: "swearing filter kids profanity",
  },

  /* ------------------------------------------------------------------ Imposter */
  {
    game: "imposter",
    id: "imp-goal",
    title: "The aim",
    text: [
      "Each round, everyone is shown the same secret word except one player, the imposter, who is told only that they are the imposter. Everyone sees the word's category.",
      "Players give clues out loud about the word, then vote on who the imposter is. The room scores by voting for the imposter; the imposter scores by not being found.",
    ],
    words: "objective how to play bluff spy undercover chameleon",
  },
  {
    game: "imposter",
    id: "imp-players",
    title: "Players and rounds",
    text: [
      "At least 3 players are needed. The host sets 1 to 15 rounds; a game is 5 rounds unless they change it.",
      "Every round has a new word and a new imposter.",
    ],
    option: "The host sets the number of rounds",
    words: "minimum maximum how many length",
  },
  {
    game: "imposter",
    id: "imp-words",
    title: "Writing the words",
    text: [
      "Before the first round every player writes words for a shared pool: at least 2 each, and more when the number of rounds needs it. Each round draws one word from the pool that hasn't been used.",
      "If two players write the same word, the pool keeps one copy and both count as its authors.",
      "The first round starts when everyone has finished. The host can start sooner once the pool has a word for every round. If the pool ends up with fewer words than rounds, the game plays as many rounds as it has words.",
    ],
    house: "In most versions of the game the app or a deck supplies the word. Here the players do, so the words suit the room.",
    words: "pool submit duplicate same start early enough",
  },
  {
    game: "imposter",
    id: "imp-grid",
    title: "The word grid",
    text: [
      "With Word grid chosen, nobody writes words. Each round the game deals a topic card of 16 words, shown to everyone, and the secret word is one of them. The imposter sees the grid too, but not which word.",
      "Anyone can be the imposter, drawn at random every round.",
      "If the host allows it, an imposter who is found gets one guess at the secret word, with 30 seconds to pick it from the grid. Nobody scores until the guess is made.",
      "An imposter who names the word scores 2 points, and the votes that found them score 1 each instead of 2. A wrong guess, or none in time, is scored as an imposter found.",
    ],
    house: "This is how The Chameleon plays. There the word is picked out with dice and a code card; here the room picks it.",
    option: "Only when the host chooses Word grid; the guess can be turned off",
    words: "chameleon sixteen topic card grid guess name word caught escape",
  },
  {
    game: "imposter",
    id: "imp-categories",
    title: "Categories",
    text: [
      "With categories from the list, a player picks each word's category from 10 drawn at random from the list, and gets a different 10 for each word. The host can switch off any categories they don't want; at least 10 stay on.",
      "With players' own categories, whoever writes a word also writes its category.",
    ],
    option: "The host chooses From the list or Players write their own",
    words: "topic theme pick ten own custom switch off remove",
  },
  {
    game: "imposter",
    id: "imp-deal",
    title: "The deal: who is the imposter",
    text: [
      "The room draws a word at random, then picks the imposter at random from everyone who didn't write that word. Whoever wrote the word is never its imposter.",
      "The imposter is drawn afresh every round. There are no turns, so the same player can be the imposter twice in a row and nobody can be ruled out by counting.",
    ],
    words: "random chosen author writer turn twice row fair",
  },
  {
    game: "imposter",
    id: "imp-card",
    title: "Your card",
    text: [
      "Your card is dealt face down. Drag across it to turn it over: it turns as far as you drag. Let go and it turns face down again. You can look again at any time during the round.",
      "The card shows the secret word, or \"Imposter\". Nobody else is sent your card, and the big screen never shows one.",
    ],
    words: "peek flip turn hide secret role see look drag",
  },
  {
    game: "imposter",
    id: "imp-clues",
    title: "Clues, and the imposter's guess",
    text: [
      "Clues are given out loud. The room names one player at random to give the first clue; after that the table decides how to go round and how many clues to give. The app does not take or check clues.",
      "The imposter may guess the word out loud whenever the table allows it. With players' own words the app does not record the guess and it scores nothing; with a word grid, a found imposter can be given a scored guess.",
    ],
    house: "Many versions let a caught imposter win by guessing the word. Here the guess is the table's business: play it however you like, but it doesn't change the scores.",
    words: "talk speak hint first starter order guess word steal out loud",
  },
  {
    game: "imposter",
    id: "imp-vote",
    title: "Voting",
    text: [
      "At any time during a round you can vote for the player you think is the imposter. You can change your vote, or take it back, until the round ends. You can't vote for yourself.",
      "Everyone can see who has voted, but not for whom. The imposter votes like everyone else; their vote can't earn anything.",
    ],
    words: "accuse change mind secret ballot self",
  },
  {
    game: "imposter",
    id: "imp-end",
    title: "Ending the round",
    text: [
      "Once you have voted, you can also vote to end the round. Taking that back takes your whole vote back: you have then voted for nobody until you pick again.",
      "When half the players want to end, a countdown of 60 seconds starts. It gets shorter with each player who joins in, down to 5 seconds when everyone wants to end. A countdown that is running is never made longer.",
      "If players change their minds and fewer than half still want to end, the countdown stops. It starts afresh if half want to end again.",
      "The round ends when the countdown runs out. Votes can still change until then. Only players who are connected count towards the half.",
      "The countdown ticks once a second for its last 10 seconds and twice a second for its last 3, and a bell rings when the round is over. The sound comes from the big screen, or from every phone when there is no big screen.",
    ],
    words: "timer countdown stopwatch finish half majority seconds stop cancel retract tick bell sound",
  },
  {
    game: "imposter",
    id: "imp-found",
    title: "Whether the imposter is found",
    text: [
      "The imposter is found only if they have more votes than any other player. A tie for the most votes means they are not found, and so does nobody voting.",
      "The big screen and every phone then show who voted for whom.",
    ],
    words: "caught tie most votes majority draw result",
  },
  {
    game: "imposter",
    id: "imp-scoring",
    title: "Scoring",
    text: [
      "A vote for the imposter earns 1 point. If the imposter is found, each of those votes earns 1 more point.",
      "An imposter who is not found earns 3 points. An imposter who is found earns nothing.",
      "The player with the most points after the last round wins. Players level on points share the place.",
    ],
    words: "points score win winner tie group award",
  },
  {
    game: "imposter",
    id: "imp-hidden",
    title: "Hidden rounds, and Reveal yourself",
    text: [
      "When the imposter is found, the round's points are shown at once. When they are not found, nobody is told who it was, and that round's points are left out of the scores until the game ends: the totals would otherwise show who voted right.",
      "After a round the imposter got away with, every phone shows a Reveal yourself button. It does something only on the imposter's phone, so pressing it gives nothing away. If the imposter uses it, the room is told who it was and the round's points are shown.",
      "Revealing is the imposter's choice and never changes anyone's score. When the game ends, every round is shown: its word, its imposter and how the vote went.",
    ],
    words: "secret reveal own up admit tell button mock end of game recap",
  },
  {
    game: "imposter",
    id: "imp-screen",
    title: "What the big screen shows",
    text: [
      "During a round the big screen shows the category, who gives the first clue, who has voted and who wants to end. It never shows the word.",
      "If the host turns on Show the vote on the big screen, it also shows how many votes each player has while the round is on. Phones never show that.",
    ],
    option: "Show the vote on the big screen is off unless the host turns it on",
    words: "live tally count display tv bias",
  },
  {
    game: "imposter",
    id: "imp-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins while a round is on watches it and is dealt in from the next round. They don't have to write words.",
      "A player who leaves is out: their vote, and any votes for them, are dropped, and the words they wrote stay in the pool. If the imposter leaves, the round ends with no points.",
      "A player who only loses their connection keeps their card and their vote. If fewer than 3 players are left when a round would start, the game ends.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },
  {
    game: "imposter",
    id: "imp-family",
    title: "Family mode",
    text: ["With family mode on, a rude word or category is turned away and the player is asked for another."],
    option: "When the host turns on Family mode",
    words: "swearing filter kids profanity",
  },

  /* ------------------------------------------------------------------ Letter Probe */
  {
    game: "probe",
    id: "probe-goal",
    title: "The aim",
    text: [
      "Everyone hides a word on a rack of face-down cards. Players take turns asking each other for letters; a letter that is there is turned face up and scores for whoever asked.",
      "The game ends when the words have been turned over. The player with the most points wins.",
    ],
    words: "objective how to play hangman guess letters probe",
  },
  {
    game: "probe",
    id: "probe-players",
    title: "Players",
    text: ["2 to 8 players. Someone who joins while a game is running watches it and plays the next one."],
    house: "The tabletop game seats 4 to a set. Here up to 8 can play one game.",
    words: "minimum maximum how many late join",
  },
  {
    game: "probe",
    id: "probe-word",
    title: "Your word, and dots",
    text: [
      "Choose a word of 4 to 12 letters. It must be in the word list (the same list Word Tiles uses): no proper names, abbreviations, hyphens or apostrophes.",
      "You may add up to 5 dots: blank cards before the word, after it, or both, never between its letters. They hide how long your word is. A rack holds 12 cards at most, dots included.",
      "You have 120 seconds to choose, and can change your word until everyone is ready. If time runs out, the room gives you a word.",
      "Nobody else is sent your word. The room checks it when you set it, so it can't turn out to be misspelled.",
    ],
    house: "In the tabletop game a misspelled word costs 100 points when it is found out. Here the room turns it away at the start.",
    words: "choose secret length blank pad disguise dictionary valid spelling",
  },
  {
    game: "probe",
    id: "probe-values",
    title: "What a card is worth",
    text: [
      "A card scores by where it sits on its rack, counting from the left: 5, 10, 15, 15, 10, 5, and then the same again for the seventh to twelfth cards. The value is shown under every card.",
      "A dot scores its slot's value like any other card.",
    ],
    words: "points slot position value score 5 10 15",
  },
  {
    game: "probe",
    id: "probe-turn",
    title: "Your turn",
    text: [
      "Ask any one opponent who still has cards face down for a letter. If they have it, one such card is turned face up, you score its value, and you ask again: the same player or another.",
      "A letter that isn't there ends your turn. You have 45 seconds for each question; if time runs out, the turn passes.",
      "The room answers, since it knows every word: nobody can answer wrongly.",
      "A player whose word is all face up keeps taking turns.",
    ],
    words: "ask question hit miss again timer time out order",
  },
  {
    game: "probe",
    id: "probe-repeats",
    title: "A letter that is there more than once",
    text: [
      "Each question turns over one card only. If the player asked has the letter more than once, they choose which one to turn over, and have 15 seconds to do it.",
      "If they don't choose in time, or are offline, the room turns over the one worth least to the asker.",
    ],
    words: "double repeated twice duplicate choose which copy",
  },
  {
    game: "probe",
    id: "probe-dots",
    title: "Asking for a dot",
    text: ["You can ask for a dot like a letter. If there is one face down, it is turned over and scores its value. If there isn't, you lose 50 points and your turn ends."],
    words: "blank penalty risk",
  },
  {
    game: "probe",
    id: "probe-guess",
    title: "Guessing a whole word",
    text: [
      "At any time, on your turn or not, you may guess an opponent's whole word, as long as 5 or more of its cards are still face down.",
      "If you are right, the whole rack is turned over and you score 100 points plus the value of every card that was face down. If you are wrong, you lose 50 points and the room is told what you guessed.",
      "A guess doesn't take or end anyone's turn.",
    ],
    house: "In the tabletop game a guess is spelled out card by card, dots and all. Here you type the word and its dots come with it.",
    words: "interrupt word bonus wrong penalty 100 50",
  },
  {
    game: "probe",
    id: "probe-last",
    title: "The last card, and the last word",
    text: [
      "Turning over a word's last face-down card scores 50 points on top of the card's value.",
      "Once only one word still has cards face down, every other player gets 2 more turns at it; the turn that was under way doesn't count as one of them. The owner of that word takes no more turns, having nobody to ask.",
      "If cards are still face down after those turns, their owner scores their values, plus 50 points for outlasting everyone, plus 100 more if 5 or more cards stayed hidden.",
    ],
    words: "end finish final bonus survivor outlast hidden",
  },
  {
    game: "probe",
    id: "probe-memory",
    title: "What you can see, and what you have to remember",
    text: [
      "Every screen shows every rack as it stands: the cards turned over, the cards still face down, and each card's value. Your own cards stay face down on your phone too, so nobody can read your word off your screen. Once you set your word it is not shown to you again.",
      "The room shows only the last thing that happened. Unless the host changes it, there is no list of the letters each player has been asked for: remembering them is part of the game.",
      "If the host turns on Strike off letters already asked, then when you ask a player, the letters (and the dot) that player has already said no to are struck off your keyboard. A letter that was found stays, because it may be there again.",
    ],
    house: "Leaving the setting off follows the tabletop rule that nobody may write down the letters asked.",
    option: "Strike off letters already asked is off unless the host turns it on",
    words: "history list notes memory asked already big screen peek own word hidden strike remove keyboard",
  },
  {
    game: "probe",
    id: "probe-leaving",
    title: "Leaving, and dropped connections",
    text: [
      "A player who leaves takes their word out of the game: nobody scores it. If fewer than 2 players are left, the game ends.",
      "A player who only loses their connection stays in. Their turns run out on the clock, and they can still be asked for letters.",
    ],
    words: "quit disconnect reconnect refresh leave",
  },

  /* ------------------------------------------------------------------ Fake Definitions */
  {
    game: "bluff",
    id: "bluff-goal",
    title: "The aim",
    text: [
      "Each round the room shows a real but obscure word. Everyone writes a made-up definition for it, and the real definition is shuffled in among them.",
      "Then everyone picks the definition they think is real. You score for picking the real one, and for every player who picks yours. The most points after the last word wins.",
    ],
    words: "objective how to play balderdash dictionary fictionary bluff",
  },
  {
    game: "bluff",
    id: "bluff-players",
    title: "Players and rounds",
    text: [
      "3 to 12 players. The host sets 1 to 15 words; a game is 5 words unless they change it.",
      "Nobody sits out to read: the room shows the word and shuffles the definitions, so everyone writes and picks every round.",
    ],
    house: "In the tabletop game one player each round reads the definitions out and doesn't pick.",
    option: "The host sets the number of words",
    words: "minimum maximum how many length dasher reader",
  },
  {
    game: "bluff",
    id: "bluff-write",
    title: "Writing a definition",
    text: [
      "You have 90 seconds to write a definition of up to 140 letters. You can change it until everyone has sent one or time runs out.",
      "If you send nothing, there is no fake from you this round, but you still pick.",
      "If two players write the same thing, near enough, it is shown once and counts for both of them.",
      "Every definition is shown starting with a capital and without a full stop at the end, so the real one can't be told apart by its punctuation.",
    ],
    words: "timer time limit length change duplicate same blank",
  },
  {
    game: "bluff",
    id: "bluff-knew",
    title: "If you know the word",
    text: [
      "If what you write is the real definition, near enough, you score 3 points for knowing it. Your answer is not shown as a separate choice, and you don't pick that round.",
      "The room judges this by comparing your words with the real definition, so a correct answer worded very differently may be treated as a fake.",
    ],
    house: "In the tabletop game the reader judges whether an answer is close enough.",
    words: "correct real true already know close enough judge",
  },
  {
    game: "bluff",
    id: "bluff-pick",
    title: "Picking",
    text: [
      "You have 60 seconds to pick the definition you think is real. You can change your pick until everyone has picked or time runs out. You can't pick your own.",
      "Until the reveal, nothing shows which definition is real, who wrote which, or what anyone picked: only how many have picked.",
    ],
    words: "vote choose guess own timer secret",
  },
  {
    game: "bluff",
    id: "bluff-scoring",
    title: "Scoring",
    text: [
      "Picking the real definition scores 2 points. Each player who picks your fake scores you 1 point.",
      "After each word the room shows the real definition, who wrote each fake and who picked it. Players level on points at the end share the place.",
    ],
    house: "The tabletop game also gives the reader points when nobody picks the real definition. Here there is no reader.",
    words: "points score fool win winner tie reveal",
  },
  {
    game: "bluff",
    id: "bluff-words",
    title: "The words",
    text: [
      "The words are real English words, with definitions written for this game. A word isn't used twice in one game.",
      "With family mode on, rude words are filtered out of what players write.",
    ],
    words: "list dictionary obscure real family filter",
  },
  {
    game: "bluff",
    id: "bluff-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins while a word is being played watches it and plays from the next word.",
      "A player who leaves while definitions are being written takes theirs with them. One who leaves during the picking leaves their fake on offer, but their pick doesn't count.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ Shade Hunt */
  {
    game: "shade",
    id: "shade-goal",
    title: "The aim",
    text: [
      "The board is a grid of 288 colours: every hue from left to right, light at the top and dark at the bottom. Each round one player, the cue giver, is shown one of them and gives a clue to it.",
      "Everyone else picks the colour they think it is. The closer your pick, the more you score. The most points after the last round wins.",
    ],
    words: "objective how to play hues cues colour color grid",
  },
  {
    game: "shade",
    id: "shade-players",
    title: "Players, rounds and the clock",
    text: [
      "2 to 25 players. The host sets 3 to 20 rounds; a game is 8 rounds unless they change it. The cue giver changes every round, everyone taking a turn in an order dealt at random; with fewer rounds than players, not everyone gives clues.",
      "The cue giver has 60 seconds for each clue. Everyone else then has the same time to pick: 15, 20, 30, 45 or 60 seconds, set by the host; it is 30 seconds unless they change it. A pick, once made, can't be changed.",
    ],
    option: "The host sets the number of rounds and the time to pick",
    words: "minimum maximum how many length timer time limit turn order",
  },
  {
    game: "shade",
    id: "shade-clues",
    title: "The clues",
    text: [
      "The first clue is one word. With a second clue on, once everyone has picked, the cue giver adds a clue of up to two words and everyone picks again; both picks score.",
      "A clue can't use a colour's name: red, orange, yellow, green, blue, purple, violet, indigo, pink, brown, black, white, grey or gray. Nor should it say where the colour is on the grid, though the room can't check that.",
      "If the cue giver gives no first clue in time, the round scores nothing. If the second clue doesn't come, the first picks still score.",
    ],
    option: "A second clue is a mode",
    words: "hint clue word two words colour names banned second timeout",
  },
  {
    game: "shade",
    id: "shade-scoring",
    title: "Scoring",
    text: [
      "A pick on the colour scores 3 points, a pick on one of the 8 squares around it scores 2, and a pick one square further out scores 1.",
      "The cue giver scores 1 point for each pick on the colour or right next to it. Players level on points at the end share the place.",
    ],
    house: "In Hues and Cues players can't pick a square someone else has taken, and the game ends after everyone has given clues once or twice. Here picks are made at the same time, so two players can pick the same square, and the host sets the number of rounds.",
    words: "points score frame square around next close win winner tie",
  },
  {
    game: "shade",
    id: "shade-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a round watches it and plays from the next round, and takes a turn at the clues after everyone already in the order.",
      "If the cue giver leaves, the round ends there and the picks already made still score. A player who leaves while everyone picks is not waited for.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ Hex Harvest */
  {
    game: "harvest",
    id: "harvest-goal",
    title: "The aim",
    text: [
      "The board is an island of land hexes. Settlements and cities on their corners collect resources (wood, brick, wool, grain and ore) whenever a hex's number is rolled. Trade them, and spend them on roads, settlements, cities and development cards.",
      "The first player to reach 10 points on their own turn wins.",
    ],
    words: "objective how to play win resources",
  },
  {
    game: "harvest",
    id: "harvest-players",
    title: "Players, the board and the pieces",
    text: [
      "3 to 6 players. With 3 or 4 the board has 19 land hexes and 9 harbours; with 5 or 6 it has 30 land hexes and 11 harbours.",
      "The land is forest (wood), hills (brick), pasture (wool), fields (grain), mountains (ore) and desert, which produces nothing. Every hex but the desert has a number from 2 to 12; the dots under it show how often it comes up.",
      "Each player has 15 roads, 5 settlements and 4 cities. There is no turn timer.",
    ],
    option: "The board is random and fair, or the beginner's layout",
    words: "minimum maximum how many hexes harbours ports pieces timer large small board",
  },
  {
    game: "harvest",
    id: "harvest-layout",
    title: "The board's layout",
    text: [
      "Random and fair: the land and the numbers are shuffled every game, and a 6 is never next to an 8 (they are rolled most often). The harbours' trades are shuffled too.",
      "Beginner's layout: one fixed board, the same every game.",
      "Either way the robber starts on the desert.",
    ],
    option: "The board is a mode",
    words: "random beginner fixed layout shuffle six eight",
  },
  {
    game: "harvest",
    id: "harvest-setup",
    title: "Setting up",
    text: [
      "In a random order, each player places a settlement and a road next to it. Then, in reverse order, each places a second settlement and road, so the last player places twice in a row.",
      "The second settlement gives one card for each land hex around it.",
      "A settlement can never be on a corner next to another settlement or city, anyone's: there is always at least one empty corner between them.",
    ],
    words: "start beginning first settlement second snake order distance rule",
  },
  {
    game: "harvest",
    id: "harvest-turn",
    title: "A turn",
    text: [
      "Roll the dice (you may play a knight first). Every settlement next to a hex with that number collects 1 card of its resource, and every city 2. The hex with the robber produces nothing.",
      "If the bank hasn't enough of a resource for everyone owed it, nobody gets any of it, unless only one player is owed it: they get what is left.",
      "Then trade and build in any order, as often as you can pay, and end your turn.",
    ],
    words: "roll dice produce collect bank runs out order",
  },
  {
    game: "harvest",
    id: "harvest-seven",
    title: "Rolling a 7 and the robber",
    text: [
      "On a 7 nobody collects. Everyone holding more than 7 cards puts back half of them, rounded down, choosing which on their own phone.",
      "Then the player who rolled moves the robber to another hex (it can't stay where it is) and takes a random card from a player with a settlement or city next to it, if anyone there has a card.",
      "A knight moves the robber the same way, without anyone putting cards back.",
    ],
    words: "seven 7 robber discard steal thief half",
  },
  {
    game: "harvest",
    id: "harvest-trading",
    title: "Trading",
    text: [
      "On your turn, after the roll, you can post an offer to the table: what you give and what you want. Everyone else can accept it, turn it down, or send a counter. You pick whom to trade with. Players only trade with the player whose turn it is.",
      "You can also trade with the bank: 4 of one resource for 1 of another. A settlement or city on a harbour makes it 3:1 for anything, or 2:1 for that harbour's resource.",
      "With 5 or 6 players there is no trading in the build phase between turns.",
    ],
    words: "trade offer counter accept bank harbour port 4:1 3:1 2:1",
  },
  {
    game: "harvest",
    id: "harvest-building",
    title: "Building",
    text: [
      "A road costs 1 wood and 1 brick, and must join one of your roads, settlements or cities. A road can't run on through a corner where someone else has built.",
      "A settlement costs 1 wood, 1 brick, 1 wool and 1 grain, and must be on one of your roads, with the distance rule: no settlement or city on any corner next to it.",
      "A city costs 2 grain and 3 ore, and replaces one of your settlements (which goes back to your supply). A development card costs 1 wool, 1 grain and 1 ore.",
      "With 5 or 6 players, after each turn every other player in turn may build or buy, but not trade or play development cards.",
    ],
    words: "road settlement city cost price build development card special build phase",
  },
  {
    game: "harvest",
    id: "harvest-dev",
    title: "Development cards",
    text: [
      "There are 25 cards with 3 or 4 players: 14 knights, 5 victory points, 2 road building, 2 year of plenty and 2 monopoly. With 5 or 6 players there are 34: 20 knights, 5 victory points, 3 road building, 3 year of plenty and 3 monopoly.",
      "Knight: move the robber and take a card. Road building: 2 roads for free. Year of plenty: any 2 cards from the bank. Monopoly: name a resource, and everyone gives you all of theirs.",
      "You can play one development card a turn, on your own turn, and not one you bought that turn. Only a knight can be played before rolling. Victory point cards are never played: they count for you, hidden from everyone else until the game ends.",
    ],
    words: "knight victory point road building year of plenty monopoly cards deck",
  },
  {
    game: "harvest",
    id: "harvest-points",
    title: "Points, longest road and largest army",
    text: [
      "A settlement is worth 1 point, a city 2, and a victory point card 1.",
      "Longest road: 2 points for the longest unbroken road of at least 5 roads. It changes hands only when someone builds a longer one. Someone else's settlement can break a road; if that leaves several players tied for longest, nobody holds it until one is ahead.",
      "Largest army: 2 points for the first player to play 3 knights, until someone plays more.",
      "You win when you have 10 points on your own turn. Points reached in the build phase between turns count at the start of your next turn.",
    ],
    words: "points score longest road largest army knights win 10 ten victory",
  },
  {
    game: "harvest",
    id: "harvest-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a game watches it. A player whose phone drops keeps their place and their cards, and is back where they were when they reconnect.",
      "A player who leaves is out of the game: their pieces come off the board and their cards go back. If it was their turn, the next player's turn starts. With one player left, they win.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },
  /* ------------------------------------------------------------------ Tile Towns */
  {
    game: "towns",
    id: "towns-goal",
    title: "The aim",
    text: [
      "Together you lay square tiles to build a countryside of roads, walled cities, monasteries, gardens and fields. On your turn you lay one tile and may put one of your followers on it.",
      "Followers score when what they stand on is finished, and at the end of the game. The most points when the tiles run out wins; players level on points share the place.",
    ],
    words: "objective how to play win winner meeple",
  },
  {
    game: "towns",
    id: "towns-players",
    title: "Players and pieces",
    text: [
      "2 to 5 players. Each has 7 followers and 1 abbot in their own colour. The order of play is dealt at random, and there is no clock: take your time.",
      "All 72 tiles are played every game. A follower that scores comes back to your hand, so you can use it again.",
    ],
    words: "minimum maximum how many followers abbot pieces colour order timer time limit",
  },
  {
    game: "towns",
    id: "towns-turn",
    title: "A turn",
    text: [
      "Your phone shows the tile you drew, and every place on the map it fits glows. Tap one and the tile goes there. Turn it with the arrow above it (or double-tap it), then tick to lay it. A tile fits when every side matches the tile next to it: road to road, city to city, field to field.",
      "Then circles show on the tile where a piece can go. Tap one for a follower on that road, city, monastery or field, or your abbot on its monastery or garden, and tick to confirm. Or lay it with no follower. You can only use a road, city or field nobody already stands on anywhere along it. Instead of putting a piece down you may take your abbot back from the map; it scores where it stood.",
      "A tile that fits nowhere is shown to everyone, put away, and you draw another.",
    ],
    words: "rotate turn place lay tile match edge follower discard no place skip",
  },
  {
    game: "towns",
    id: "towns-scoring",
    title: "Scoring during the game",
    text: [
      "A road scores as soon as both its ends are closed (by a village, a city, a monastery or by looping round): 1 point a tile.",
      "A city scores as soon as its walls are closed all the way round: 2 points a tile and 2 for each pennant.",
      "A monastery or garden scores 9 as soon as all eight tiles around it are laid. Only the abbot can go on a garden; a follower or the abbot can go on a monastery.",
      "Taking your abbot back scores its monastery or garden as it stands: 1 point for its own tile and 1 for each tile around it.",
      "When a road or city is shared (two cities or roads joined by a tile), it scores for whoever has the most followers on it. A tie scores in full for everyone tied. Its followers then go home.",
    ],
    words: "points score road city pennant monastery garden abbot majority tie shared finished complete",
  },
  {
    game: "towns",
    id: "towns-end",
    title: "The end of the game and fields",
    text: [
      "When the last tile is laid, every piece still on the map scores. An unfinished road: 1 point a tile. An unfinished city: 1 a tile and 1 a pennant. A monastery or garden: 1 for itself and 1 for each tile around it.",
      "Followers on fields are farmers. They lie down, never come back during the game, and score only at the end: each field scores 3 points for every finished city it touches, for whoever has the most farmers in it. Rivers, roads and city walls split fields.",
    ],
    words: "end final farmer farmers field fields unfinished incomplete lie down",
  },
  {
    game: "towns",
    id: "towns-river",
    title: "The river",
    text: [
      "With the river on, the game starts at the spring instead of the start tile, and the 12 river tiles are drawn first, the lake last. Each one must carry the river on from its open end, and the river can't bend the same way twice in a row, so it never turns back on itself.",
      "Nobody can stand on the river; it splits the fields either side of it. River tiles otherwise score like any other tile.",
    ],
    option: "The river is a mode, on unless the host turns it off",
    words: "river spring lake water bend u-turn",
  },
  {
    game: "towns",
    id: "towns-more",
    title: "More tiles",
    text: [
      "The host can play with 2, 3, 5 or 10 sets of the base tiles instead of one. Each player gets more followers, but fewer than the tiles grow by, so running out still matters: 10 with twice the tiles, 14 with three times, 20 with five and 28 with ten. There is still one abbot each, and one river.",
      "Every set adds a turn for each tile, so a game with ten sets is a very long one.",
    ],
    option: "How many tiles is the host's to set",
    house: "More sets of tiles is our own variant.",
    words: "big map more tiles sets multiplier long game followers meeples",
  },
  {
    game: "towns",
    id: "towns-gates",
    title: "City gates",
    text: [
      "With city gates on (they are unless the players turn them off), seven more tiles are shuffled in, one of each, and one more set of them with each extra set of base tiles. On each, a road runs up to a city's wall and ends at its gate: from the side (two, turning either way), straight on, between two towns, round to the far town's gate, and up to a corner town's gate from below or from the side.",
      "A gate ends the road like a village does, so a road from a gate to another gate or village is finished. The road and the city stay apart: a follower on the road doesn't count towards the city.",
      "Between them they cover every way a tile's sides can be city, road and field that the base tiles don't, so fewer tiles fit nowhere.",
    ],
    option: "City gates are a mode, on unless the players turn them off",
    house: "City gates are our own tiles.",
    words: "gate gates city road extra tiles fill gap fits nowhere",
  },
  {
    game: "towns",
    id: "towns-powers",
    title: "Power pieces",
    text: [
      "With power pieces on, everyone starts with a mason. Whenever you score a finished city with a pennant in it, you earn one more power, picked at random. You can use one power with each tile you lay; tap it in the bar above your tiles to get it ready, and tap it again to put it away.",
      "Mason: lay your tile in any empty square next to the map, even where its sides don't match. A side that doesn't match closes whatever runs into it: a road ends there, and a city gets a new wall, so it can be finished. A mason can instead mend a wall a saboteur broke (Repair), and the city scores if that finishes it.",
      "Saboteur: lay your tile anywhere next to a city with a side that isn't city. That city's wall breaks: it can't be finished until someone mends it with a mason, so for now it only scores the smaller points at the end. A city with a watchtower can't be broken.",
      "Bridge: put a bridge on a tile already on the map whose two opposite sides are fields, with a road running up to each of them. The bridge carries the road across, making the two roads one; it scores if that finishes it. Then lay your tile as usual.",
      "Watchtower: put it on a city you hold (you have the most followers there, or are tied for it). No saboteur can break that city's walls. Then lay your tile as usual.",
    ],
    option: "Power pieces are a mode, off unless the players turn them on",
    house: "Power pieces are our own variant.",
    words: "power powers mason saboteur bridge watchtower breach wall repair mend anywhere mismatch",
  },
  {
    game: "towns",
    id: "towns-hand",
    title: "A hand of tiles",
    text: [
      "With hands on, the river is drawn one tile at a time as usual. Once the lake is laid, everyone is dealt 5 tiles from the pile, which only they can see on their phone.",
      "On your turn, pick one of your tiles and lay it as usual, then draw one to fill your hand again. At the start of your turn, any tile in your hand that fits nowhere on the map is put away and swapped for one from the pile.",
      "When the pile runs out, play goes on until everyone has laid every tile in their hand. Then the end of the game scores as usual.",
    ],
    option: "A hand of tiles is a mode",
    house: "Hands of tiles are our own variant.",
    words: "hand five tiles hold choose pick private swap play out",
  },
  {
    game: "towns",
    id: "towns-tiles",
    title: "The tiles",
    text: [
      "A (2): a monastery with a road. B (4): a monastery. C (1): a city on all four sides, with a pennant. D (4): a city edge and a straight road; one of them is the start tile. E (5): a city edge; one has a garden. F (2): a city across the tile, with a pennant. G (1): a city across the tile.",
      "H (3): two city edges on opposite sides; one has a garden. I (2): two city edges on sides next to each other. J (3): a city edge and a road bending right. K (3): a city edge and a road bending left. L (3): a city edge and three roads meeting at a village.",
      "M (2): a city corner with a pennant. N (3): a city corner; one has a garden. O (2): a city corner with a pennant and a road bend. P (3): a city corner and a road bend. Q (1): a city on three sides with a pennant. R (3): a city on three sides. S (2): a city on three sides with a pennant and a road. T (1): a city on three sides and a road.",
      "U (8): a straight road; two have a garden. V (9): a road bend; two have a garden. W (4): three roads meeting at a village. X (1): a crossroads. That is 72 tiles, 7 of them with a garden.",
      "The river (12): the spring (1), straight river (2), river bends (2), a bridge (1), a bend with a road (1), a city on both banks (1), a bend with a city corner (1), a monastery with a road (1), a city on one bank (1) and the lake (1).",
    ],
    house: "Gardens are on 7 of the base tiles: our own choice of tiles. The river is our own mix, close to the official one.",
    words: "tile list counts how many kinds start tile garden",
  },
  {
    game: "towns",
    id: "towns-art",
    title: "The tile art and colours",
    text: [
      "The host picks how the tiles are drawn: a Painted countryside (mown fields, trees, stone walls and red roofs), an Aerial patchwork (the land from high above: crop fields, hedgerows and rooftops) or Children's scribbles (crayon on paper). The rules are the same in every style.",
      "Whatever someone holds is shaded in their colour: the roofs and walls of a city (with flags on its walls), the surface of a road, a field (with a fence along its edges) and the ground round a monastery or garden. When two or more players tie, it is striped in all their colours. Finished cities and roads keep the colour of whoever scored them.",
      "Each player's latest tile glows in their colour until they lay their next one.",
    ],
    option: "The tile art is a mode",
    words: "theme style look art painted aerial scribbles colour shading glow latest held owner",
  },
  {
    game: "towns",
    id: "towns-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a game watches it and plays the next one. A refreshed or dropped phone picks the game up where it is.",
      "A player who leaves takes their pieces off the map, and their turns are skipped. With fewer than 2 players left the game ends there and scores as it stands.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ On the Dial */
  {
    game: "dial",
    id: "dial-goal",
    title: "The aim",
    text: [
      "Each round shows a scale between two opposites, like cold to hot. One player, the reader, is shown where a hidden target sits on it, and gives a clue: something that, to them, sits about there.",
      "Everyone else turns their own dial to where they think the clue puts the target. The closer your dial, the more you score. The most points after the last round wins.",
    ],
    words: "objective how to play wavelength psychic scale spectrum target",
  },
  {
    game: "dial",
    id: "dial-players",
    title: "Players, rounds and the clock",
    text: [
      "2 to 25 players. The host sets 3 to 20 rounds; a game is 8 rounds unless they change it. The reader changes every round, everyone taking a turn in an order dealt at random; with fewer rounds than players, not everyone reads.",
      "The reader has 60 seconds to give a clue of up to 40 letters. Then everyone else has the same time to set their dial: 15, 20, 30, 45 or 60 seconds, set by the host; it is 30 seconds unless they change it. A dial, once locked in, can't be changed.",
    ],
    option: "The host sets the number of rounds and the time to turn the dial",
    words: "minimum maximum how many length timer time limit reader turn order",
  },
  {
    game: "dial",
    id: "dial-clue",
    title: "The clue",
    text: [
      "Anything goes as a clue: a word, a name, a thing, a short phrase. The target never sits right at either end, so there is room to aim on both sides.",
      "If the reader gives no clue in time, or leaves before giving one, the round scores nothing for anyone.",
    ],
    words: "hint clue word phrase reader timeout edge",
  },
  {
    game: "dial",
    id: "dial-scoring",
    title: "Scoring",
    text: [
      "The dial runs from 0 at the left end to 100 at the right. Within 3 of the target scores 4 points, within 8 scores 3, and within 13 scores 2. Further off scores nothing.",
      "The reader scores the average of everyone's points that round, rounded, so a clear clue pays the reader too. Players level on points at the end share the place.",
    ],
    house: "In Wavelength the team agrees on one dial and the reader's team scores together. Here everyone sets their own dial and scores for themselves.",
    words: "points score bullseye bands close average reader win winner tie",
  },
  {
    game: "dial",
    id: "dial-scales",
    title: "The scales",
    text: [
      "About 140 scales written for this game: classic ones anyone can place a thing on, and silly ones for laughs. The host picks classic, silly or both; a scale isn't used twice in one game.",
    ],
    option: "Which scales is a mode",
    words: "list cards opposites classic silly deck",
  },
  {
    game: "dial",
    id: "dial-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a round watches it and plays from the next round, and takes a turn to read after everyone already in the order.",
      "If the reader leaves, the round ends there: with a clue given, the dials already set still score. A player who leaves while the dials are turned is not waited for.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ Then & Now */
  {
    game: "timeline",
    id: "timeline-goal",
    title: "The aim",
    text: [
      "The timeline starts with one moment in history, dated. Each round the room shows another moment without its date, and everyone works out when it happened, all at the same time.",
      "Then the date is shown and the card joins the timeline, so each round there is more to go by and less room between the cards. The most points after the last card wins.",
    ],
    words: "objective how to play timeline history dates wits wagers",
  },
  {
    game: "timeline",
    id: "timeline-players",
    title: "Players, rounds and the clock",
    text: [
      "1 to 25 players. The host sets 3 to 20 cards; a game is 8 cards unless they change it.",
      "Everyone has the same time to guess: 15, 20, 30, 45, 60 or 90 seconds, set by the host; it is 30 seconds unless they change it. The round ends when everyone has guessed or time runs out. A guess, once sent, can't be changed.",
    ],
    option: "The host sets the number of cards and the time to guess",
    words: "minimum maximum how many length timer time limit change",
  },
  {
    game: "timeline",
    id: "timeline-levels",
    title: "Levels",
    text: [
      "Easy deals moments most people could put a date to, and keeps every card in a game at least 10 years from every other. Medium mixes those with well-known moments whose dates take more thought, at least 5 years apart. Historian deals lesser-known moments with some of the well-known ones among them, and two can be from the same year.",
      "The card the timeline starts with is always a well-known one. No moment comes up twice in a game, and none is older than 5000 BC.",
    ],
    option: "The level is a mode",
    words: "difficulty easy medium historian hard gap same year",
  },
  {
    game: "timeline",
    id: "timeline-place",
    title: "Placing a card",
    text: [
      "In the placing game you tap the spot on the timeline where the card goes: before the first card, between two cards, or after the last, then place it.",
      "The right spot scores 3 points. Once the timeline has 5 cards, a spot one away from the right one scores 1. When the card is from the same year as one already down, either side of that card is right.",
    ],
    words: "place slot spot position order before after between points score same year tie",
  },
  {
    game: "timeline",
    id: "timeline-years",
    title: "Guessing the year",
    text: [
      "In the years game you type the year it happened instead, AD or BC. The closest guess scores 3 points and the next closest 1; players who are as close as each other score the same. Guessing the exact year scores 2 more.",
      "Distance is counted in years either way, so guessing over and guessing under are the same.",
    ],
    house: "In Wits & Wagers, a guess over the answer can't win. Here the closest guess wins whichever side it is.",
    option: "How to guess is a mode",
    words: "year date type number bc ad closest exact over under points score",
  },
  {
    game: "timeline",
    id: "timeline-bets",
    title: "Bets",
    text: [
      "With bets on, once the years are in, every year guessed is shown lowest first with who guessed it, and everyone has 20 seconds to back the one they think is closest. You can back your own. Backing a closest year scores 2 points, on top of anything your own guess scored.",
      "There is one bet each, and it can't be changed. If everyone guessed the same year there is nothing to bet on, and the answer is shown straight away.",
      "Bets need the years game and at least 3 players.",
    ],
    house: "In Wits & Wagers each player bets two chips on the board, with longer odds on the outer answers. Here there is one bet, and backing the closest guess always scores the same.",
    option: "Bets are a mode",
    words: "bet wager back chips odds wits wagers closest",
  },
  {
    game: "timeline",
    id: "timeline-reveal",
    title: "The answer",
    text: [
      "After each card the room shows its date, everyone's guess, how far off it was and what it scored, and the timeline with the card in place. The host moves on to the next card. Players level on points at the end share the place.",
    ],
    words: "reveal answer date score win winner tie next",
  },
  {
    game: "timeline",
    id: "timeline-moments",
    title: "The moments",
    text: [
      "About 300 moments from all over the world and all of history, from the building of the Great Pyramid to this decade. A date that spans years, like a war or a trial, is placed by the year it began; a date shown as \"about\" is placed by the year given.",
    ],
    words: "list cards events history dates span about circa",
  },
  {
    game: "timeline",
    id: "timeline-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a round watches it and plays from the next card.",
      "A player who leaves while everyone is guessing takes their guess with them. One who leaves during the bets leaves their year on offer, but their own bet doesn't count.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ Who Wrote That? */
  {
    game: "things",
    id: "things-goal",
    title: "The aim",
    text: [
      "Each round the room shows a prompt and everyone answers it without signing their answer. The answers are put up, shuffled, for everyone to see.",
      "Players then take turns matching an answer to the player who wrote it. You score for every match you make, and most of all for being the last writer nobody has matched.",
    ],
    words: "objective how to play game of things guess who anonymous",
  },
  {
    game: "things",
    id: "things-players",
    title: "Players and rounds",
    text: [
      "3 to 12 players. The host sets 1 to 15 prompts; a game is 5 prompts unless they change it.",
      "Nobody sits out to read: the room shows the prompt and the answers, so everyone writes and guesses every round.",
    ],
    house: "In the tabletop game one player each round reads the answers out, and the game lasts until everyone has been the reader once.",
    option: "The host sets the number of prompts",
    words: "minimum maximum how many length reader",
  },
  {
    game: "things",
    id: "things-write",
    title: "Writing an answer",
    text: [
      "You have 90 seconds to write an answer of up to 100 letters. You can change it until everyone has sent one or time runs out.",
      "If you send nothing, you watch that round's guessing: you can't guess, and there is nothing of yours to match.",
      "If fewer than 3 answers come in, there is nothing to work out: the answers are shown with their writers and nobody scores.",
    ],
    words: "timer time limit length change blank miss too few",
  },
  {
    game: "things",
    id: "things-turn",
    title: "Guessing",
    text: [
      "One of the writers, picked at random, guesses first. On your turn, pick an answer and say which player wrote it. You can't pick your own answer or yourself.",
      "If you are right, you score 1 point, that player is out of the round, and you guess again. If you are wrong, the turn passes to the next writer who hasn't been matched. Everyone sees each guess and whether it was right.",
      "You have 45 seconds for each guess; if time runs out, the turn passes.",
      "A player who has been matched takes no more turns that round.",
    ],
    words: "turn match right wrong out eliminated timer order pass",
  },
  {
    game: "things",
    id: "things-end",
    title: "The end of a round, and scoring",
    text: [
      "The round ends when only one writer is left unmatched. That writer scores 6 points.",
      "The room then shows who wrote every answer and who matched it. The player with the most points after the last prompt wins; players level on points share the place.",
    ],
    words: "last standing bonus points score win winner tie reveal",
  },
  {
    game: "things",
    id: "things-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins while a prompt is being played watches it and plays from the next one.",
      "A player who leaves during the guessing has their answer shown as theirs, and nobody scores it. If that leaves one writer unmatched, the round ends and that writer scores.",
      "A player who only loses their connection stays in: their turns run out on the clock, and they can still be matched.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },
  {
    game: "things",
    id: "things-family",
    title: "Family mode",
    text: ["With family mode on, rude words are filtered out of the answers."],
    option: "When the host turns on Family mode",
    words: "swearing filter kids profanity",
  },

  /* ------------------------------------------------------------------ Patchwork */
  {
    game: "patch",
    id: "patch-goal",
    title: "The aim",
    text: [
      "Everyone writes something to draw. Each prompt gets its own sheet of paper, cut into squares, and the room draws every sheet together: a different person draws each square.",
      "When every square is drawn, the sheets are shown whole and the room rates each one. The better a sheet you drew on turns out, the more you score.",
    ],
    words: "objective how to play exquisite corpse collaborative drawing mosaic",
  },
  {
    game: "patch",
    id: "patch-players",
    title: "Players, sheets and games",
    text: [
      "2 to 16 players. The host cuts each sheet into 2 × 2, 2 × 3, 3 × 3, 3 × 4 or 4 × 4 squares; it is 2 × 3 unless they change it.",
      "The host sets 1 to 5 games; it is 1 game unless they change it. Each game starts with new prompts, and the scores add up.",
    ],
    option: "The host sets the squares on a sheet and the number of games",
    words: "minimum maximum how many grid size layout rounds",
  },
  {
    game: "patch",
    id: "patch-prompt",
    title: "Writing a prompt",
    text: [
      "You have 60 seconds to write a prompt of up to 80 letters. You can change it until everyone has sent one or time runs out.",
      "If you would rather not write one, or you run out of time, the room gives your sheet a prompt from its pack.",
    ],
    words: "timer time limit length change blank surprise pack",
  },
  {
    game: "patch",
    id: "patch-turns",
    title: "Drawing turns",
    text: [
      "There is a turn for every square on a sheet, and everyone draws at once. On the first turn you draw a square of your own sheet. After that you are moved to other people's sheets, never the one you drew on the turn before.",
      "The room chooses your square: an empty one next to squares that are already drawn, so there is something to join on to.",
      "You see the sheet's prompt, where your square sits on the sheet, and the near edge of each drawn square beside yours. You don't see the rest of the sheet.",
      "The host sets the time for a square, from 30 to 120 seconds; it is 60 seconds unless they change it. When time runs out, what you have drawn is handed in.",
      "With more squares than players you come back to sheets you have drawn on, in a different square. With fewer squares than players you only draw on some of the sheets.",
    ],
    option: "The host sets the time to draw a square",
    words: "square assigned neighbour edge strip hint timer order rotation own sheet",
  },
  {
    game: "patch",
    id: "patch-reveal",
    title: "The reveal and the rating",
    text: [
      "The sheets are shown one at a time, in a random order. Each square plays as a short time-lapse, in the order the squares were drawn.",
      "Everyone then rates the sheet from 0 to 5 stars, except the player who wrote its prompt. You have 20 seconds, and can change your rating until everyone has rated or time runs out.",
      "After the rating the room shows who wrote the prompt and who drew each square.",
    ],
    words: "vote stars score timelapse replay anonymous who drew",
  },
  {
    game: "patch",
    id: "patch-scoring",
    title: "Scoring",
    text: [
      "A sheet's rating is the average of the stars it was given. Everyone who drew on the sheet scores 10 points for each star of that average, however many of its squares they drew.",
      "The player who wrote the sheet's prompt scores 2 more points per star on top.",
      "A square left blank earns nothing for whoever was meant to draw it. A sheet nobody rates scores nothing.",
      "The player with the most points after the last game wins; players level on points share the place.",
    ],
    words: "points average bonus author win winner tie leaderboard",
  },
  {
    game: "patch",
    id: "patch-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins while a game is being played watches it and plays from the next game.",
      "If a player leaves, their sheet stays in the game and the others finish it; that takes a turn or two more than usual. A square they had not handed in goes to someone else on a later turn.",
      "A player who only loses their connection stays in. A square they don't hand in is left blank, and after 2 turns missed in a row they are taken out of the game.",
      "If only one player is left, the game ends.",
    ],
    words: "late disconnect reconnect quit refresh leave blank",
  },
  {
    game: "patch",
    id: "patch-family",
    title: "Family mode",
    text: ["With family mode on, rude words are filtered out of the prompts."],
    option: "When the host turns on Family mode",
    words: "swearing filter kids profanity",
  },

  /* ------------------------------------------------------------------ Pinpoint */
  {
    game: "map",
    id: "map-goal",
    title: "The aim",
    text: [
      "Each round the room names something to find, and everyone drops one pin on a map of the world that has no names on it, only coastlines and country borders.",
      "The closer your pin, the more it scores, with a little more for being quick. The most points after the last place wins.",
    ],
    words: "objective how to play geography guess where geoguessr",
  },
  {
    game: "map",
    id: "map-players",
    title: "Players and places",
    text: [
      "1 to 25 players: it can be played alone. The host sets 3 to 20 places; a game is 8 places unless they change it.",
      "There are ten kinds of thing to find: a country, a city, a capital, a famous building or landmark, a natural feature, where a historic event happened, the country a famous person was born in, the country a dish or drink comes from, a country an animal lives in, and the country a flag belongs to. A game takes the kinds in turn, and never asks for the same thing twice.",
      "A capital is asked for one of two ways: the city is named and you pin its country, or the country is named and you pin the city. The line under the name says which.",
      "A flag is shown with no name. Two pairs of flags look alike (Chad and Romania, Indonesia and Monaco): each pair is one question, and a pin in either country is on the spot.",
      "A dish or an animal can belong to several countries. A pin in any of them is on the spot, and a miss is measured to the nearest of them.",
      "The host can switch kinds off, and choose which continents the places come from.",
      "Every place is marked easy, medium or hard. The host can ask for one of those, or leave it mixed. If the kinds and continents chosen don't hold enough places of that difficulty for the game, the next nearest difficulty is let in.",
      "The host can choose a preset deck instead: Ancient world, Battles and wars, Sport, Science and discovery, or Arts and music. A deck has its own places from all over the world, so the kinds, the continents and the difficulty are not used.",
    ],
    option: "The host sets the number of places, the kinds, the continents, the difficulty, or a preset deck",
    words: "minimum maximum how many solo modes categories rounds difficulty easy medium hard mixed deck preset theme ancient battles wars sport science arts music",
  },
  {
    game: "map",
    id: "map-round",
    title: "A round",
    text: [
      "The place to find shows on its own first, for 2 seconds unless the host changes it (0 to 10 seconds). Then the map opens and the clock starts.",
      "The map always opens zoomed out: on the whole world, or on the continent when the host has chosen just one. Drag to move it, pinch or use the buttons to zoom, and tap to drop your pin. Tap again to move it.",
      "Press the button to hand your pin in. It can't be changed after that. The host sets the time to pin, from 10 to 60 seconds; it is 30 seconds unless they change it.",
      "If time runs out with a pin on the map that you haven't handed in, it counts. With no pin, you score nothing for the round.",
      "The round ends when everyone has pinned or time runs out.",
    ],
    option: "The host sets the pause before the map opens and the time to pin",
    words: "timer pause zoom pin submit change deadline reset",
  },
  {
    game: "map",
    id: "map-scoring",
    title: "Scoring",
    text: [
      "A pin on the spot scores 1000 points. A pin within 25 kilometres counts as on the spot. Beyond that, points fall away with distance.",
      "How fast they fall depends on the continents in play. With the whole world, a pin 2000 kilometres off scores about 370. With one continent a miss costs more: in Europe, 600 kilometres off scores about 370.",
      "For a country, or the country a famous person was born in, anywhere inside its borders is on the spot. Outside, the distance is measured to the nearest point of its border.",
      "A quick pin earns up to 100 more points: all of it for a pin on the spot the moment the map opens, none at the deadline, and less the further off the pin is, so a fast wild guess earns almost nothing.",
      "The host can switch the bonus for speed off. Then only how close the pin is counts, and the clock is just the time you have.",
      "Players level on points share the place.",
    ],
    words: "points distance kilometres border inside speed bonus fast quick time proximity accuracy only off tie win winner",
  },
  {
    game: "map",
    id: "map-modes",
    title: "Modes",
    text: [
      "In setup the players vote on these and the host decides. Some don't go together: one that can't be used is switched off and says why.",
      "Closest wins: only the closest pin scores, 1 point a round. Of two pins as close as each other, the earlier one wins. There is no bonus for speed.",
      "Elimination: the furthest pin each round is out, and so is anyone still in who doesn't pin. Of two pins as far off as each other, the later one goes out. Staying in scores 1 point a round, and the game lasts until one player is left, however many places were asked for. Players who are out keep pinning for fun and score nothing. It needs at least 3 players.",
      "Elimination takes the place of the other ways to score: closest wins, hints and the bonus for speed are off with it.",
      "Hints over time: each place starts as a vague clue (which continent), then a narrower one a third of the way through the time (the country a place is in, the first letter of a country's name, a person's trade, an event's year), then the name for the last third. A pin on the first clue is worth 3 times its points, on the second 2 times. There is no bonus for speed. Hints can't be used with closest wins.",
      "Country borders: switched off, the map shows coastlines only. The answer is still lit up.",
    ],
    option: "Every mode is off unless the host turns it on (borders are on)",
    words: "modes closest wins elimination out knocked last standing hints clues time multiplier borders coastlines conflict locked vote",
  },
  {
    game: "map",
    id: "map-teams",
    title: "Teams",
    text: [
      "The host can split the room into 2 to 4 teams, with at least two players on each, so teams need at least 4 players. The room deals the teams at random; setup shows who is on each, and the host can shuffle them. Someone who joins after the game starts goes on the smallest team.",
      "Everyone still drops their own pin. A round's points go to the team, and everyone on a team has the team's score. There are three ways a team's pins become its points.",
      "Nearest pin: the team scores its closest pin.",
      "Average: the team scores the average of its members' points. A member who doesn't pin counts as nothing, so it pays for everyone to pin.",
      "Vote on a pin: once the pins are in, each team sees its own pins on the map (not the answer, and not the other teams' pins) and has 20 seconds to vote on the one that counts. The pin with the most votes scores; if the vote is level, the earlier pin does. A team with only one pin has nothing to vote on.",
      "With teams there is no elimination. With closest wins, the team whose counting pin is closest takes the round; an average can't be used with closest wins. When teams vote on a pin there is no bonus for speed.",
    ],
    option: "Teams are off unless the host turns them on",
    words: "teams team sides split shuffle nearest average vote pick choose counts",
  },  {
    game: "map",
    id: "map-bets",
    title: "Bets",
    text: [
      "With bets on, once the pins are in everyone sees them all on the map, before the answer, and has 20 seconds to back the one they think is closest. You can back your own, or bet without having pinned. There is one bet each, and it can't be changed.",
      "Backing the closest pin scores 250 points, on top of anything your own pin scored; with closest wins it scores 1 point. Two pins as close as each other both count. With only one pin there is nothing to bet on.",
      "Bets need at least 3 players, and are off with teams and in elimination.",
    ],
    house: "This is the betting from Wits & Wagers. There each player bets two chips, with longer odds on the outer answers; here there is one bet, and backing the closest pin always scores the same.",
    option: "Bets are a mode",
    words: "bet wager back chips odds wits wagers closest pin",
  },

  {
    game: "map",
    id: "map-zoom",
    title: "Zooming in",
    text: [
      "The host can play the whole game in one place: Europe, Africa, the United States, Canada, China, Russia or Australia, or on the streets of Winnipeg or Brandon (see below). The map opens there, and a miss costs more than on the world map.",
      "Europe and Africa play as they do when the host picks that one continent.",
      "Inside a country the map also shows its states or provinces, and the places are the country's own: its states or provinces (anywhere inside one is on the spot), and its cities, buildings and landmarks, natural features and events. Where the list of kinds says Countries, that means the states or provinces. People, dishes, animals, flags and capitals are not asked for.",
      "The United States has all 50 states, Canada its 13 provinces and territories, Australia its 8 states and territories, and China its 31 provinces and regions. Russia has about 30 of its better-known regions; the rest are drawn but not asked for.",
      "The preset decks are of the whole world, so they can't be used inside a country.",
    ],
    option: "The game is on the whole world unless the host zooms in",
    words: "zoom country region states provinces territories united states america usa canada china russia australia europe africa continent",
  },
  {
    game: "map",
    id: "map-streets",
    title: "Streets of Winnipeg and Brandon",
    text: [
      "The host can play the whole game on one city's streets: Winnipeg's or Brandon's. Each place is a street, named, and the map is the city's street map with no names on it: the streets, the rivers, the railways and the city limits.",
      "A pin anywhere on any stretch of the street with that name is on it. Off it, the distance is to the nearest point of the street, and a miss of a kilometre or two costs a lot.",
      "When the answer is out the street lights up, and the map moves to it and zooms in, naming the streets as it gets close enough: the main roads first, then the side streets.",
      "Easy streets are the main roads and the ones everyone in the city knows; medium, the other through roads and long streets; hard, the rest. Only streets inside the city limits, at least 400 m long, are asked for.",
      "The kinds of place to find and the borders setting don't apply: it is streets, on a street map.",
    ],
    option: "The game is on the whole world unless the host picks a city",
    words: "streets street city winnipeg brandon manitoba road avenue map names",
    house: "The street map is OpenStreetMap's (© OpenStreetMap contributors, under the Open Database Licence). A street is as OpenStreetMap names it.",
  },
  {
    game: "map",
    id: "map-answer",
    title: "The answer",
    text: [
      "After each round the map moves to the answer and shows every pin, with a line to the place it was measured to, how far off it was, and what it scored.",
      "The host moves on to the next place.",
    ],
    words: "reveal zoom lines pins next",
  },
  {
    game: "map",
    id: "map-places",
    title: "The map and the places",
    text: [
      "The map shows countries only, with no names. States and provinces show only when the game is zoomed in on one country.",
      "The countries asked for are the member states of the United Nations (all but Tuvalu, which is too small for the map). Very small countries and island nations come up less often than the rest.",
      "A famous person's country is the present-day country they were born in, which is not always where they lived or what the place was called then.",
      "Places whose country is disputed are left out.",
    ],
    house: "Country borders follow Natural Earth, a public-domain map. Some borders are disputed; the map shows them as that dataset draws them.",
    words: "borders disputed which countries list born birthplace natural earth",
  },
  {
    game: "map",
    id: "map-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a round watches it and plays from the next place.",
      "A player who leaves keeps the points they had. A player who only loses their connection stays in, and scores nothing for rounds they miss.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ Cover Names */
  {
    game: "codes",
    id: "codes-goal",
    title: "The aim",
    text: [
      "Twenty-five words lie on the table. Some belong to the red team, some to the blue team, some to nobody, and one is the assassin. Only the two spymasters know which is which.",
      "Each spymaster gives one-word clues to help their team pick out its own words. The first team to find all its words wins.",
    ],
    words: "objective how to play codenames spies agents word association",
  },
  {
    game: "codes",
    id: "codes-teams",
    title: "Players and teams",
    text: [
      "4 to 12 players, in two teams. Each team has one spymaster; everyone else on it guesses.",
      "The room deals the teams and the spymasters at random. Before play starts, anyone can change sides or take the spymaster's seat, and the host can shuffle again. Play can start once each team has a spymaster and at least one guesser.",
      "The team that goes first is picked at random and has 9 words to find; the other has 8. There are 7 bystanders and 1 assassin.",
    ],
    words: "minimum maximum how many sides random choose spymaster first",
  },
  {
    game: "codes",
    id: "codes-clue",
    title: "Giving a clue",
    text: [
      "On your team's turn, the spymaster gives one word and a number from 1 to 9: the number of words on the table the clue points at.",
      "The clue must be a single word, and it can't be a word that is still face down on the table. The room checks both.",
      "Anything else about a fair clue is for the table to agree: the room can't judge whether a clue is a form of a word on the table, or a hint about where a word sits. The spymaster says nothing else and gives nothing away with a look.",
    ],
    house: "The board game also allows a clue of zero or of no limit. Here the number is always 1 to 9.",
    words: "one word number hint illegal allowed invalid",
  },
  {
    game: "codes",
    id: "codes-guess",
    title: "Guessing",
    text: [
      "The team's guessers then pick words one at a time. To pick a word, hold it for a moment on your phone; a quick tap does nothing, so a slip of the finger can't cost the game. Any guesser on the team can pick.",
      "If the word is your team's, you may go on. You can pick up to one more word than the clue's number, which lets you go back for a word from an earlier clue.",
      "If it is a bystander, your turn ends. If it is the other team's, your turn ends and it counts as found for them. If it is the assassin, your team loses at once.",
      "After at least one pick, any guesser can end the turn.",
    ],
    words: "hold press pick wrong bystander neutral opponent assassin extra pass stop",
  },
  {
    game: "codes",
    id: "codes-clock",
    title: "The turn clock",
    text: ["There is no clock unless the host sets one: 60, 90, 120 or 180 seconds for a clue, and the same again for the guessing. When it runs out, the turn passes to the other team."],
    option: "The host sets the turn clock",
    words: "timer time limit slow",
  },
  {
    game: "codes",
    id: "codes-end",
    title: "Winning",
    text: [
      "A team wins by having all its words found, even when the last one was picked by the other team by mistake.",
      "A team that picks the assassin loses. Once the game is over, every word is shown for what it was.",
    ],
    words: "win lose winner end assassin last word",
  },
  {
    game: "codes",
    id: "codes-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a game goes straight onto the smaller team as a guesser.",
      "If a spymaster leaves, one of their team takes the seat. A team left with fewer than 2 players can't go on, and the other team wins.",
      "A player who only loses their connection keeps their place; with a turn clock on, the turn passes when it runs out.",
    ],
    words: "late disconnect reconnect quit refresh leave",
  },

  /* ------------------------------------------------------------------ In Sync */
  {
    game: "mind",
    id: "mind-goal",
    title: "The aim",
    text: [
      "Everyone holds cards numbered from 1 to 100, and nobody shows theirs. Together you must play every card onto one pile in rising order, lowest first.",
      "You may not say or signal anything about your numbers. All you have is timing: the longer everyone waits, the higher the next card must be.",
      "Everyone wins or loses together.",
    ],
    words: "objective how to play the mind cooperative coop silent telepathy",
  },
  {
    game: "mind",
    id: "mind-players",
    title: "Players, levels and the big screen",
    text: [
      "2 to 8 players. Level 1 deals everyone 1 card, level 2 deals 2, and so on, from a fresh shuffle each level.",
      "The more players, the fewer levels: 12 levels with 2 players, 10 with 3, 8 with 4, 6 with 5, 5 with 6, and 4 with 7 or 8.",
      "The game is made for a big screen: it is the table, showing the cards just played, the lives and stars, and who holds how many cards. Phones show only your own hand.",
    ],
    house: "The card game is for 2 to 4 players. Here it stretches to 8 with shorter games, so the pile still runs from 1 to 100.",
    words: "minimum maximum how many length deal tv",
  },
  {
    game: "mind",
    id: "mind-play",
    title: "Playing a card",
    text: [
      "There are no turns. Whenever you think your lowest card is the lowest one anyone holds, tap it. You can only ever play your lowest card.",
      "After a level is dealt, play opens after 3 seconds, so everyone can look at their cards.",
      "A level ends when every hand is empty. The host then deals the next one.",
    ],
    words: "turn order tap lowest pause deal",
  },
  {
    game: "mind",
    id: "mind-mistake",
    title: "Mistakes and lives",
    text: [
      "If a card is played while someone else holds a lower one, that is a mistake. The room loses a life, every card lower than the one played is thrown out face up, and the big screen says who was holding them.",
      "Play stops for a few seconds after a mistake, then carries on from the card that was played.",
      "You start with one life for each player, up to 5. When the last life goes, the game is lost.",
    ],
    words: "wrong order life lost caught discard penalty lose",
  },
  {
    game: "mind",
    id: "mind-timing",
    title: "Close calls and slow connections",
    text: [
      "A card is timed from the moment you tapped it, not from when it reached the room, so a slow connection doesn't cost you a close call. A tap is trusted up to a fifth of a second back.",
      "Two cards tapped almost together are forgiven: if the lower card was tapped within 0.15 seconds after the higher one, they go down in the right order and no life is lost. The host can make this stricter (no forgiveness) or more generous (0.3 seconds).",
      "Because of this, a card that looks wrong is not called a mistake at once: the room waits a fraction of a second for a lower card that may be on its way.",
    ],
    option: "The host sets how forgiving close calls are",
    house: "At a table the players judge a near-tie themselves. Here the room does, by the clock.",
    words: "lag ping latency sync tie simultaneous grace forgiving strict fair",
  },
  {
    game: "mind",
    id: "mind-stars",
    title: "Throwing stars",
    text: [
      "You start with 1 throwing star. Any player can ask to use one. If every player who still holds cards agrees, each of them throws out their lowest card, face up, and play carries on.",
      "You can take your request back until everyone has agreed.",
    ],
    words: "shuriken star discard agree vote help",
  },
  {
    game: "mind",
    id: "mind-rewards",
    title: "Rewards, and winning",
    text: [
      "Finishing level 2, 5 or 8 earns a throwing star (3 at most). Finishing level 3, 6 or 9 earns a life (5 at most).",
      "Finish the last level and the game is won.",
    ],
    words: "bonus earn extra win final level",
  },
  {
    game: "mind",
    id: "mind-joining",
    title: "Joining late, leaving, and dropped connections",
    text: [
      "Someone who joins during a level watches it and is dealt in at the next one.",
      "A player who leaves has their cards thrown out face up, and the level carries on. With fewer than 2 players left, the game ends.",
      "A player who only loses their connection keeps their cards, and the room has to wait for them or the host can remove them.",
    ],
    words: "late disconnect reconnect quit refresh leave stuck waiting kick",
  },

  /* ------------------------------------------------------------------ both */
  {
    game: "telephone",
    id: "room-host",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby options settings setup name rename change colour color",
  },
  {
    game: "tiles",
    id: "room-host-tiles",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby options settings setup name rename change colour color",
  },
  {
    game: "imposter",
    id: "room-host-imposter",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on from each round's result and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next round",
  },
  {
    game: "probe",
    id: "room-host-probe",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby options settings setup name rename change colour color",
  },
  {
    game: "bluff",
    id: "room-host-bluff",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each word and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next word",
  },
  {
    game: "things",
    id: "room-host-things",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each prompt and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next prompt",
  },
  {
    game: "codes",
    id: "room-host-codes",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, shuffles the teams and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby shuffle teams options settings setup name rename change",
  },
  {
    game: "shade",
    id: "room-host-shade",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each round and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next round",
  },
  {
    game: "harvest",
    id: "room-host-harvest",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby",
  },
  {
    game: "towns",
    id: "room-host-towns",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby options settings setup name rename change colour color",
  },
  {
    game: "dial",
    id: "room-host-dial",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each round and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next round",
  },
  {
    game: "timeline",
    id: "room-host-timeline",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each card and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next card",
  },
  {
    game: "mind",
    id: "room-host-mind",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, deals each level and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next level deal",
  },
  {
    game: "map",
    id: "room-host-map",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each place and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next place",
  },
  {
    game: "patch",
    id: "room-host-patch",
    title: "The host, and choosing the game",
    text: [
      "The big screen is the host whenever one is connected; otherwise the first player to join is. The host changes settings, starts games, moves on after each sheet and can remove players.",
      "In the lobby each player has one vote for the next game. When the host closes the vote, the game with the most votes is chosen. A tie is settled at random between the tied games that suit the number of players, and with no votes at all the room plays Drawing Telephone.",
      "Then everyone sees that game's options. Players can vote on its modes, and the count shows beside each one. Only the host can change anything, and can take the room's picks in one tap. A mode that doesn't go with another is switched off and says why. The host starts the game, or sends the room back to the vote.",
      "You are asked for your name once on a device. A new room uses the same name, and you can change it in the lobby. You also get a colour of your own there, which you can change to any colour nobody else in the room has; it's your colour in every game in that room.",
    ],
    words: "vote game choose pick kick remove big screen tie random lobby next sheet",
  },
];

/** Lower-case words of a search, with punctuation dropped. */
export function searchTerms(query: string): string[] {
  return query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w !== "");
}

/**
 * The rules that answer a search: every word typed must appear (as the start of a word) in the rule's title,
 * text, notes or extra search terms. With nothing typed, all the rules of `game`. Title matches come first.
 */
export function findRules(query: string, game: GameId, rules: readonly Rule[] = RULES): Rule[] {
  const terms = searchTerms(query);
  if (terms.length === 0) return rules.filter((r) => r.game === game);
  const hay = (r: Rule): string => ` ${[r.title, ...r.text, r.house ?? "", r.option ?? "", r.words ?? ""].join(" ").toLowerCase().replace(/[^a-z0-9]+/g, " ")}`;
  const hits = rules.filter((r) => {
    const text = hay(r);
    return terms.every((t) => text.includes(` ${t}`));
  });
  const inTitle = (r: Rule): boolean => terms.some((t) => ` ${r.title.toLowerCase()}`.includes(` ${t}`));
  // The current game's rules first, then title matches.
  return hits.sort((a, b) => Number(b.game === game) - Number(a.game === game) || Number(inTitle(b)) - Number(inTitle(a)));
}
