import type { MapDeck } from "@dtg/protocol";

/**
 * Pinpoint's preset decks: a theme, as a list of the places in it by the name the question shows. A deck
 * takes the place of the host's choice of kinds, continents and difficulty, and plays on the whole world.
 * Each holds at least as many places as the longest game.
 */
export const DECKS: Record<Exclude<MapDeck, "none">, readonly string[]> = {
  ancient: [
    "Stonehenge", "The Colosseum", "The Acropolis", "Petra", "Persepolis", "The Great Pyramid of Giza", "Abu Simbel", "Karnak Temple", "Leptis Magna",
    "The Terracotta Army", "The Great Wall at Badaling", "Angkor Wat", "Borobudur", "Great Zimbabwe", "Chichén Itzá", "The Pyramid of the Sun at Teotihuacan",
    "Machu Picchu", "The Nazca Lines", "Tiwanaku", "The eruption that buried Pompeii", "The assassination of Julius Caesar", "The Battle of Marathon",
    "The Battle of Thermopylae", "The discovery of Tutankhamun's tomb", "Socrates", "Alexander the Great", "Cleopatra", "Confucius",
    "Siddhartha Gautama, the Buddha",
  ],
  battles: [
    "The storming of the Bastille", "The Battle of Waterloo", "The D-Day landings", "The signing of the Treaty of Versailles", "The Nuremberg trials",
    "The Battle of Hastings", "The assassination of Archduke Franz Ferdinand", "The Battle of Stalingrad", "The Battle of Marathon", "The Battle of Thermopylae",
    "The fall of Constantinople", "The Battle of Gettysburg", "The attack on Pearl Harbor", "The Battle of the Alamo", "The fall of Tenochtitlan",
    "The atomic bombing of Hiroshima", "The Battle of Sekigahara", "The fall of Saigon", "The Mongol sack of Baghdad", "The signing of the Korean armistice",
    "The Battle of Isandlwana", "The Battle of El Alamein", "The Battle of Adwa", "Bolívar's victory at the Battle of Boyacá", "The Eureka Stockade",
  ],
  sport: [
    "Zinedine Zidane", "Rafael Nadal", "Cristiano Ronaldo", "Novak Djokovic", "Roger Federer", "Luka Modrić", "Sachin Tendulkar", "Yao Ming", "Naomi Osaka",
    "Manny Pacquiao", "Mohamed Salah", "Haile Gebrselassie", "Eliud Kipchoge", "Didier Drogba", "Sadio Mané", "George Weah", "Samuel Eto'o", "Muhammad Ali",
    "Michael Jordan", "Serena Williams", "Wayne Gretzky", "Usain Bolt", "Pelé", "Neymar", "Ayrton Senna", "Diego Maradona", "Lionel Messi", "Luis Suárez",
    "Donald Bradman", "Cathy Freeman", "Jonah Lomu", "The first modern Olympic Games", "The Rumble in the Jungle", "Uruguay's shock World Cup win at the Maracanã",
    "The first World Cup final", "The Sydney Olympics", "The Melbourne Olympics", "Maracanã Stadium", "Melbourne Cricket Ground",
  ],
  science: [
    "Isaac Newton", "Charles Darwin", "Galileo Galilei", "Albert Einstein", "Marie Curie", "Nicolaus Copernicus", "Alfred Nobel", "Avicenna (Ibn Sina)",
    "Ernest Rutherford", "Yuri Gagarin", "Neil Armstrong", "Steve Jobs", "Elon Musk", "Ernő Rubik", "Roald Amundsen", "Edmund Hillary",
    "Gutenberg prints his Bible", "The Wright brothers' first powered flight", "The launch of Apollo 11", "The Trinity test, the first nuclear explosion",
    "The launch of Sputnik", "The first human heart transplant", "The fossil “Lucy” is found", "The first ascent of Mount Everest",
    "The asteroid impact that ended the dinosaurs", "The Tunguska explosion", "The Chernobyl disaster", "The Fukushima nuclear accident", "Kennedy Space Center",
  ],
  arts: [
    "William Shakespeare", "Paul McCartney", "Adele", "J. K. Rowling", "Claude Monet", "Coco Chanel", "Leonardo da Vinci", "Michelangelo", "Dante Alighieri",
    "Luciano Pavarotti", "Ludwig van Beethoven", "Johann Sebastian Bach", "Wolfgang Amadeus Mozart", "Pablo Picasso", "Salvador Dalí", "Miguel de Cervantes",
    "Vincent van Gogh", "Rembrandt", "Hans Christian Andersen", "Edvard Munch", "Björk", "Frédéric Chopin", "Leo Tolstoy", "Pyotr Tchaikovsky",
    "Fyodor Dostoevsky", "Audrey Hepburn", "Bono", "Oscar Wilde", "Franz Kafka", "Rabindranath Tagore", "Jackie Chan", "Akira Kurosawa", "Hayao Miyazaki",
    "Bong Joon-ho", "Miriam Makeba", "Chinua Achebe", "Fela Kuti", "Freddie Mercury", "Elvis Presley", "Marilyn Monroe", "Beyoncé", "Walt Disney",
    "Taylor Swift", "Frida Kahlo", "Bob Marley", "Gabriel García Márquez", "Shakira", "Pablo Neruda", "Kylie Minogue", "Peter Jackson",
    "The Beatles' rooftop concert", "The Woodstock festival", "The Louvre", "Sydney Opera House", "The Hobbiton film set",
  ],
};
