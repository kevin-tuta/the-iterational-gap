import type { MapKind, MapLevel, MapPickedKind } from "@dtg/protocol";

/**
 * How hard each of Pinpoint's places is to find: 1 easy, 2 medium, 3 hard. Only the easy and the hard ones
 * are listed, by the name the question shows; everything else is medium. A judgement call throughout, made
 * for a mixed room of adults: review it as you review the places. For a famous person it is how well known
 * the country they were born in is, not how famous they are. A capital, and a flag, is as hard as its country
 * (see questions.ts), so none are listed here.
 */
const EASY: Record<MapPickedKind, readonly string[]> = {
  country: [
    "Egypt", "South Africa", "Madagascar", "China", "India", "Japan", "Russia", "Saudi Arabia", "Turkey", "Indonesia", "Mongolia", "France", "Germany", "Italy",
    "Spain", "United Kingdom", "Ireland", "Iceland", "Norway", "Sweden", "Finland", "Greece", "Portugal", "Poland", "Ukraine", "Canada", "United States",
    "Mexico", "Cuba", "Brazil", "Argentina", "Chile", "Peru", "Australia", "New Zealand",
  ],
  city: [
    "Cairo", "Cape Town", "Tokyo", "Beijing", "Shanghai", "Hong Kong", "Seoul", "Mumbai", "Delhi", "Bangkok", "Singapore", "Dubai", "London", "Dublin", "Paris",
    "Madrid", "Barcelona", "Lisbon", "Rome", "Venice", "Berlin", "Amsterdam", "Athens", "Stockholm", "Oslo", "Reykjavík", "Moscow", "Istanbul", "New York",
    "Los Angeles", "Chicago", "Miami", "San Francisco", "Washington, D.C.", "Las Vegas", "Honolulu", "Toronto", "Vancouver", "Mexico City", "Havana",
    "Rio de Janeiro", "Buenos Aires", "Sydney", "Melbourne",
  ],
  building: [
    "Eiffel Tower", "The Louvre", "Notre-Dame de Paris", "Big Ben", "Tower Bridge", "Buckingham Palace", "Stonehenge", "The Colosseum", "Leaning Tower of Pisa",
    "St. Peter's Basilica", "Sagrada Família", "Brandenburg Gate", "The Acropolis", "Taj Mahal", "The Great Wall at Badaling", "The Forbidden City", "Burj Khalifa",
    "The Great Pyramid of Giza", "Statue of Liberty", "Empire State Building", "The White House", "Golden Gate Bridge", "The Hollywood Sign", "Mount Rushmore",
    "CN Tower", "Christ the Redeemer", "Machu Picchu", "Sydney Opera House", "Sydney Harbour Bridge",
  ],
  event: [
    "The storming of the Bastille", "The D-Day landings", "The fall of the Berlin Wall", "The eruption that buried Pompeii", "The assassination of Julius Caesar",
    "The Great Fire of London", "The Chernobyl disaster", "The signing of the Declaration of Independence", "The assassination of John F. Kennedy",
    "The Boston Tea Party", "The launch of Apollo 11", "Martin Luther King Jr.'s “I Have a Dream” speech", "The attack on Pearl Harbor", "The Great Chicago Fire",
    "The great San Francisco earthquake", "The atomic bombing of Hiroshima", "The Tiananmen Square protests", "The handover of Hong Kong", "The fall of Saigon",
    "The first ascent of Mount Everest", "The discovery of Tutankhamun's tomb", "The Sydney Olympics", "The Melbourne Olympics",
  ],
  person: [
    "William Shakespeare", "Isaac Newton", "Charles Darwin", "Queen Victoria", "Paul McCartney", "Adele", "J. K. Rowling", "Napoleon Bonaparte", "Joan of Arc",
    "Claude Monet", "Zinedine Zidane", "Leonardo da Vinci", "Galileo Galilei", "Michelangelo", "Ludwig van Beethoven", "Johann Sebastian Bach", "Angela Merkel",
    "Pablo Picasso", "Rafael Nadal", "Cristiano Ronaldo", "Vincent van Gogh", "Leo Tolstoy", "Yuri Gagarin", "Socrates", "Roger Federer", "Mahatma Gandhi",
    "Confucius", "Mao Zedong", "Jackie Chan", "Genghis Khan", "Nelson Mandela", "Cleopatra", "George Washington", "Abraham Lincoln", "Martin Luther King Jr.",
    "Elvis Presley", "Marilyn Monroe", "Michael Jordan", "Beyoncé", "Walt Disney", "Neil Armstrong", "Taylor Swift", "Frida Kahlo", "Fidel Castro", "Bob Marley",
    "Usain Bolt", "Pelé", "Neymar", "Diego Maradona", "Lionel Messi", "Steve Irwin",
  ],
  capital: [],
  flag: [],
  nature: [
    "Mount Kilimanjaro", "Victoria Falls", "Table Mountain", "Mount Everest", "Mount Fuji", "Mont Blanc", "The Matterhorn", "Mount Etna", "Mount Vesuvius",
    "Loch Ness", "Mount Olympus", "The Black Forest", "The White Cliffs of Dover", "The Grand Canyon", "Niagara Falls", "Old Faithful geyser", "Death Valley",
    "The Everglades", "Sugarloaf Mountain", "Uluru", "Bondi Beach",
  ],
  food: [
    "Pizza", "Parmesan", "Paella", "Tapas", "Baguette", "Champagne", "Fish and chips", "Haggis", "Scotch whisky", "Feta", "Bratwurst", "Guinness", "Sushi", "Sake",
    "Peking duck", "Pad thai", "Tandoori chicken", "Bourbon", "Maple syrup", "Tacos", "Guacamole", "Tequila", "Vegemite",
  ],
  animal: [
    "Red kangaroo", "Koala", "Platypus", "Tasmanian devil", "Wombat", "Emu", "Dingo", "Kiwi", "Giant panda", "Komodo dragon", "Ring-tailed lemur", "Bald eagle",
    "American bison", "Grizzly bear", "American alligator", "Galápagos giant tortoise",
  ],
};

const HARD: Record<MapPickedKind, readonly string[]> = {
  // Every very small state and island nation is hard as well (see `levelOf`).
  country: [
    "Benin", "Burkina Faso", "Burundi", "Central African Republic", "Republic of the Congo", "Djibouti", "Equatorial Guinea", "Eritrea", "Eswatini", "Gabon",
    "The Gambia", "Guinea", "Guinea-Bissau", "Lesotho", "Liberia", "Malawi", "Mauritania", "Rwanda", "Sierra Leone", "South Sudan", "Togo", "Armenia",
    "Azerbaijan", "Bhutan", "Kuwait", "Kyrgyzstan", "Laos", "Tajikistan", "Timor-Leste", "Turkmenistan", "Albania", "Bosnia and Herzegovina", "Latvia",
    "Lithuania", "Luxembourg", "Moldova", "Montenegro", "North Macedonia", "Slovakia", "Slovenia", "Belize", "El Salvador", "Honduras", "Nicaragua",
    "Trinidad and Tobago", "Guyana", "Suriname", "Solomon Islands",
  ],
  city: [
    "Abuja", "Dakar", "Accra", "Kinshasa", "Luanda", "Dar es Salaam", "Khartoum", "Algiers", "Tunis", "Kampala", "Antananarivo", "Timbuktu", "Harare", "Maputo",
    "Tripoli", "Windhoek", "Bengaluru", "Lahore", "Dhaka", "Ulaanbaatar", "Tashkent", "Samarkand", "Almaty", "Amman", "Colombo", "Yangon", "Phnom Penh", "Baku",
    "Tbilisi", "Vladivostok", "Novosibirsk", "Lyon", "Kraków", "Bucharest", "Sofia", "Belgrade", "Zagreb", "Minsk", "Riga", "Tallinn", "Vilnius", "Calgary",
    "Guadalajara", "San José", "Guatemala City", "Port-au-Prince", "Santo Domingo", "Salvador", "Manaus", "Córdoba", "Ushuaia", "Valparaíso", "Medellín",
    "Cartagena", "La Paz", "Montevideo", "Asunción", "Georgetown", "Paramaribo", "Darwin", "Hobart", "Alice Springs", "Christchurch", "Queenstown",
    "Port Moresby", "Suva",
  ],
  building: [
    "St Mark's Basilica", "Florence Cathedral", "Guggenheim Museum Bilbao", "The Winter Palace", "The Atomium", "Charles Bridge", "Hungarian Parliament Building",
    "Schönbrunn Palace", "Belém Tower", "The Golden Temple", "Potala Palace", "Oriental Pearl Tower", "Borobudur", "Fushimi Inari Shrine", "Himeji Castle",
    "Shwedagon Pagoda", "Gyeongbokgung Palace", "The Registan", "Wat Arun", "Persepolis", "Abu Simbel", "Karnak Temple", "Bibliotheca Alexandrina",
    "Hassan II Mosque", "The Great Mosque of Djenné", "The rock-hewn churches of Lalibela", "Great Zimbabwe", "Leptis Magna", "Gateway Arch", "Willis Tower",
    "Château Frontenac", "The Pyramid of the Sun at Teotihuacan", "The Miraflores Locks of the Panama Canal", "The Cathedral of Brasília", "Teatro Amazonas",
    "The Obelisk of Buenos Aires", "Las Lajas Sanctuary", "The Salt Cathedral of Zipaquirá", "La Moneda Palace", "Tiwanaku", "Melbourne Cricket Ground",
    "Parliament House in Canberra", "The Royal Exhibition Building", "The Beehive",
  ],
  event: [
    "Luther posts his 95 theses", "Gutenberg prints his Bible", "The sealing of Magna Carta", "The Battle of Thermopylae",
    "Gold is found at Sutter's Mill, starting the California Gold Rush", "The Trinity test, the first nuclear explosion", "The Salem witch trials",
    "The fall of Tenochtitlan", "The asteroid impact that ended the dinosaurs", "The Klondike Gold Rush", "The Battle of Sekigahara",
    "Gandhi's Salt March reaches the sea", "The Bhopal gas disaster", "The Mongol sack of Baghdad", "The Tunguska explosion", "The launch of Sputnik",
    "The signing of the Korean armistice", "The Battle of Isandlwana", "The Soweto uprising", "The first human heart transplant", "The Battle of El Alamein",
    "The Aswan High Dam is finished", "The Battle of Adwa", "The fossil “Lucy” is found", "The Rumble in the Jungle",
    "The capture of the Inca emperor Atahualpa", "Brasília becomes the capital", "The rescue of 33 trapped miners", "The strongest earthquake ever recorded",
    "The capture of Che Guevara", "The first World Cup final", "Bolívar's victory at the Battle of Boyacá", "The Eureka Stockade",
    "The signing of the Treaty of Waitangi", "The sinking of the Rainbow Warrior", "Women win the vote, a world first",
  ],
  person: [
    "Luciano Pavarotti", "Miguel de Cervantes", "Alfred Nobel", "Edvard Munch", "Roald Amundsen", "Marie Curie", "Frédéric Chopin", "Nicolaus Copernicus",
    "Pyotr Tchaikovsky", "Fyodor Dostoevsky", "Alexander the Great", "Audrey Hepburn", "Bono", "Oscar Wilde", "Franz Kafka", "Luka Modrić", "Ernő Rubik",
    "Mother Teresa", "Rabindranath Tagore", "Akira Kurosawa", "Naomi Osaka", "Bong Joon-ho", "Aung San Suu Kyi", "Avicenna (Ibn Sina)", "Omar Khayyam", "Saladin",
    "Sukarno", "Lee Kuan Yew", "Muhammad Yunus", "Miriam Makeba", "Kofi Annan", "Haile Selassie", "Haile Gebrselassie", "Wangari Maathai", "Eliud Kipchoge",
    "Chinua Achebe", "Fela Kuti", "Didier Drogba", "Sadio Mané", "George Weah", "Samuel Eto'o", "Patrice Lumumba", "Julius Nyerere", "Freddie Mercury",
    "Albert Camus", "Yves Saint Laurent", "Idi Amin", "Paul Kagame", "Robert Mugabe", "Margaret Atwood", "Celia Cruz", "Rihanna", "Toussaint Louverture",
    "Rubén Blades", "Oscar Niemeyer", "Che Guevara", "Jorge Luis Borges", "Pablo Neruda", "Mario Vargas Llosa", "Evo Morales", "Donald Bradman", "Cathy Freeman",
    "Ernest Rutherford", "Jonah Lomu", "Russell Crowe",
  ],
  capital: [],
  flag: [],
  nature: [
    "Mount Nyiragongo", "The Avenue of the Baobabs", "Erta Ale lava lake", "Fish River Canyon", "Mount Toubkal", "Lake Assal", "Lake Nakuru", "Mount Bromo",
    "The stone pillars of Zhangjiajie", "Mount Kinabalu", "The Chocolate Hills", "The Valley of Geysers in Kamchatka", "Wadi Rum", "Sigiriya rock",
    "Phang Nga Bay", "The Darvaza gas crater", "Mayon volcano", "Annapurna", "Huangshan, the Yellow Mountain", "Plitvice Lakes", "The North Cape", "Lake Bled",
    "The Dune of Pilat", "The Hopewell Rocks on the Bay of Fundy", "Copper Canyon", "Arenal volcano", "The Blue Mountains of Jamaica", "Kaieteur Falls",
    "Mount Roraima", "Rainbow Mountain", "The dunes of Lençóis Maranhenses", "Colca Canyon", "Wave Rock", "The Bungle Bungle Range", "Cradle Mountain",
    "Mount Ngauruhoe", "Franz Josef Glacier", "Mount Wilhelm",
  ],
  food: [
    "Smørrebrød", "Köttbullar", "Halloumi", "Rendang", "Laksa", "Adobo", "Plov", "Khachapuri", "Mansaf", "Kabsa", "Bobotie", "Bunny chow", "Koshari", "Ugali",
    "Nyama choma", "Fufu", "Thieboudienne", "Harissa", "Piri-piri chicken", "Ackee and saltfish", "Ropa vieja", "Pupusas", "Gallo pinto", "Baleada", "Griot",
    "Mangú", "Bandeja paisa", "Chivito", "Salteñas", "Pabellón criollo", "Chipa", "Cuy", "Damper", "Hokey pokey ice cream", "Lolly cake", "Kokoda", "Mumu",
  ],
  animal: [
    "Tuatara", "Raggiana bird-of-paradise", "Golden snub-nosed monkey", "Proboscis monkey", "Wild Bactrian camel", "Przewalski's horse", "Saiga", "Arabian oryx",
    "Malayan tapir", "Fossa", "Aye-aye", "Okapi", "Bonobo", "Ethiopian wolf", "Gelada", "Mandrill", "Shoebill", "Barbary macaque", "Pygmy hippopotamus",
    "Saimaa ringed seal", "Olm", "Pyrenean desman", "Marsican brown bear", "Kri-kri", "Gila monster", "Cuban crocodile", "Bee hummingbird", "Spirit bear",
    "Golden lion tamarin", "Maned wolf", "Darwin's rhea",
  ],
};

export const LEVEL_LISTS = { easy: EASY, hard: HARD };

const sets = (lists: Record<MapPickedKind, readonly string[]>) => Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, new Set(v)])) as Partial<Record<MapKind, Set<string>>>;
const easy = sets(EASY);
const hard = sets(HARD);

/** How hard one question is, by its kind and the name it shows. */
export const levelOf = (kind: MapKind, title: string): MapLevel => (easy[kind]?.has(title) ? 1 : hard[kind]?.has(title) ? 3 : 2);
