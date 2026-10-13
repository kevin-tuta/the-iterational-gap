/**
 * Imposter: everyone but one player knows a secret word. The talking (clues, accusations, the imposter's
 * guess at the word) happens in the room; the app only deals the cards, takes the vote and keeps score.
 */
export const IMPOSTER = {
  wordMax: 40,
  categoryMax: 40,
  minRounds: 1,
  maxRounds: 15,
  /** With categories from the list, a player picks each word's category from this many. */
  categoriesOffered: 10,
  /** Fewest categories the host can leave switched on. */
  minCategories: 10,
  /** Fewest words each player writes before the first round. */
  minWordsEach: 2,
  /** The countdown that ends a round: this long when half the players want to end, this short when all do. */
  countdownMaxSeconds: 60,
  countdownMinSeconds: 5,
  points: {
    /** For a vote for the imposter. */
    vote: 1,
    /** More for that vote when the imposter is found. */
    found: 1,
    /** To an imposter who is not found. */
    escaped: 3,
    /** Word-grid mode: to an imposter who is found but then names the secret word. */
    guessed: 2,
  },
  /** Word-grid mode: words on a topic card, and the time a found imposter has to name the secret one. */
  gridWords: 16,
  guessSeconds: 30,
} as const;

/** Where a round's secret word comes from: the players write a pool of words, or the room deals a topic card of sixteen (the Chameleon way). */
export const IMPOSTER_SOURCES = ["players", "grid"] as const;
export type ImposterSource = (typeof IMPOSTER_SOURCES)[number];

/** How the room gets each word's category: picked from ten off the list, or written by the player. */
export const IMPOSTER_CATEGORY_MODES = ["list", "own"] as const;
export type ImposterCategoryMode = (typeof IMPOSTER_CATEGORY_MODES)[number];

/** Words each player writes before the first round: enough between them for every round. */
export function imposterWordsEach(rounds: number, players: number): number {
  return Math.max(IMPOSTER.minWordsEach, Math.ceil(rounds / Math.max(1, players)));
}

/**
 * How long the end-of-round countdown runs with `ending` of `players` wanting to end: nothing below half,
 * the longest at half, the shortest when everyone does, and evenly spaced in between.
 */
export function imposterCountdownSeconds(ending: number, players: number): number | null {
  if (players <= 0) return null;
  const half = Math.ceil(players / 2);
  if (ending < half) return null;
  if (ending >= players) return IMPOSTER.countdownMinSeconds;
  const share = (ending - half) / (players - half);
  return Math.round(IMPOSTER.countdownMaxSeconds - (IMPOSTER.countdownMaxSeconds - IMPOSTER.countdownMinSeconds) * share);
}

/** The imposter is found only with more votes than anyone else: a tie for the most is not enough. */
export function imposterFound(imposter: string, votes: readonly string[]): boolean {
  const counts = new Map<string, number>();
  for (const v of votes) counts.set(v, (counts.get(v) ?? 0) + 1);
  const mine = counts.get(imposter) ?? 0;
  if (mine === 0) return false;
  for (const [player, n] of counts) if (player !== imposter && n >= mine) return false;
  return true;
}

/** The categories the game offers. The host can switch any of them off. */
export const IMPOSTER_CATEGORIES: readonly string[] = [
  "Animals", "Pets", "Birds", "Sea creatures", "Insects", "Dinosaurs", "Farm animals", "Zoo animals",
  "Fruit", "Vegetables", "Breakfast foods", "Desserts", "Snacks", "Fast food", "Pizza toppings", "Sandwiches",
  "Drinks", "Hot drinks", "Sweets and candy", "Ice cream flavours", "Things in a fridge", "Herbs and spices", "Cheeses", "Soups",
  "Countries", "Cities", "Capital cities", "Islands", "Rivers and lakes", "Mountains", "Famous landmarks", "Holiday destinations",
  "Sports", "Olympic events", "Ball games", "Winter sports", "Water sports", "Board games", "Card games", "Video games",
  "Playground games", "Hobbies", "Outdoor activities", "Things at a gym", "Dances", "Martial arts", "Things at a fairground", "Party games",
  "Films", "Animated films", "TV shows", "Cartoon characters", "Superheroes", "Film villains", "Fairy tales", "Children's books",
  "Book characters", "Musical instruments", "Music genres", "Bands", "Famous singers", "Musicals", "Mythical creatures", "Monsters",
  "Jobs", "Jobs in a hospital", "Jobs in a school", "School subjects", "Things in a classroom", "Things in an office", "Tools", "Inventions",
  "Vehicles", "Cars", "Things with wheels", "Things that fly", "Boats and ships", "Trains and stations", "Things at an airport", "Road signs",
  "Things in a kitchen", "Kitchen gadgets", "Things in a bathroom", "Things in a bedroom", "Things in a garage", "Things in a garden", "Furniture", "Household chores",
  "Clothes", "Shoes", "Hats", "Things you wear in winter", "Jewellery", "Fabrics", "Things in a handbag", "Things in a pocket",
  "Things at the beach", "Things at a park", "Things in a forest", "Things at a campsite", "Things in the sky", "Weather", "Flowers", "Trees",
  "Things in space", "Planets and moons", "Natural disasters", "Things underground", "Things in the ocean", "Things in a desert", "Things on a farm", "Things in a city",
  "Shops", "Things in a supermarket", "Things at a cinema", "Things at a hospital", "Things at a wedding", "Things at a birthday party", "Things in a restaurant", "Things in a hotel",
  "Holidays and festivals", "Christmas", "Halloween", "Summer", "Winter", "Things you do at the weekend", "Things you do in the morning", "Bedtime",
  "Body parts", "Emotions", "Colours", "Shapes", "Numbers and maths", "Languages", "Toys", "Things for a baby",
  "Gadgets", "Apps and websites", "Things with a screen", "Things with buttons", "Things that make noise", "Things that are hot", "Things that are cold", "Things that are round",
  "Things that are sticky", "Things that smell", "Things that are tiny", "Things that are huge", "Things that are expensive", "Things you can't buy", "Things you collect", "Things you lose",
  "Famous people", "Historical figures", "Scientists", "Explorers", "Kings and queens", "Ancient civilisations", "Wonders of the world", "Things in a museum",
  "Pirates", "Knights and castles", "Wizards and magic", "Robots", "Spies", "Circus acts", "Superpowers", "Things in a dream",
];
