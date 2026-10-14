import type { MapContinent } from "@dtg/protocol";

/**
 * What Pinpoint asks for, besides countries: cities, buildings and landmarks, events, and famous people.
 * Written for this game. Each entry names its country as the outline data does (see countries.ts); a place
 * in a country that spans two continents says which one it is in when that isn't the country's main one.
 * Coordinates are to the nearest kilometre or so, which is far finer than the game scores.
 *
 * Left out on purpose: places whose country is disputed, and people whose birthplace has changed hands
 * or is argued over, since the game would have to rule on it.
 */

/** [name, country, latitude, longitude, continent?] */
export type Spot = readonly [name: string, country: string, lat: number, lon: number, continent?: MapContinent];
/** [what happened, when, country, latitude, longitude, continent?] */
export type Happening = readonly [title: string, when: string, country: string, lat: number, lon: number, continent?: MapContinent];
/** [name, what they are known as, the country they were born in] */
export type Person = readonly [name: string, known: string, country: string];

export const CITIES: readonly Spot[] = [
  // Africa
  ["Cairo", "Egypt", 30.04, 31.24], ["Alexandria", "Egypt", 31.2, 29.92], ["Lagos", "Nigeria", 6.52, 3.38], ["Abuja", "Nigeria", 9.06, 7.49],
  ["Nairobi", "Kenya", -1.29, 36.82], ["Cape Town", "South Africa", -33.92, 18.42], ["Johannesburg", "South Africa", -26.2, 28.05],
  ["Addis Ababa", "Ethiopia", 9.03, 38.74], ["Casablanca", "Morocco", 33.57, -7.59], ["Marrakesh", "Morocco", 31.63, -7.99], ["Dakar", "Senegal", 14.72, -17.47],
  ["Accra", "Ghana", 5.6, -0.19], ["Kinshasa", "Dem. Rep. Congo", -4.44, 15.27], ["Luanda", "Angola", -8.84, 13.23], ["Dar es Salaam", "Tanzania", -6.79, 39.21],
  ["Khartoum", "Sudan", 15.5, 32.56], ["Algiers", "Algeria", 36.75, 3.06], ["Tunis", "Tunisia", 36.81, 10.18], ["Kampala", "Uganda", 0.35, 32.58],
  ["Antananarivo", "Madagascar", -18.88, 47.51], ["Timbuktu", "Mali", 16.77, -3.01], ["Harare", "Zimbabwe", -17.83, 31.05], ["Maputo", "Mozambique", -25.97, 32.57],
  ["Tripoli", "Libya", 32.89, 13.19], ["Windhoek", "Namibia", -22.56, 17.08],
  // Asia
  ["Tokyo", "Japan", 35.68, 139.69], ["Osaka", "Japan", 34.69, 135.5], ["Kyoto", "Japan", 35.01, 135.77], ["Beijing", "China", 39.9, 116.4],
  ["Shanghai", "China", 31.23, 121.47], ["Hong Kong", "Hong Kong", 22.32, 114.17], ["Seoul", "South Korea", 37.57, 126.98], ["Pyongyang", "North Korea", 39.02, 125.75],
  ["Mumbai", "India", 19.08, 72.88], ["Delhi", "India", 28.61, 77.21], ["Kolkata", "India", 22.57, 88.36], ["Bengaluru", "India", 12.97, 77.59],
  ["Karachi", "Pakistan", 24.86, 67.01], ["Lahore", "Pakistan", 31.55, 74.34], ["Dhaka", "Bangladesh", 23.81, 90.41], ["Kathmandu", "Nepal", 27.72, 85.32],
  ["Bangkok", "Thailand", 13.76, 100.5], ["Hanoi", "Vietnam", 21.03, 105.85], ["Ho Chi Minh City", "Vietnam", 10.82, 106.63], ["Singapore", "Singapore", 1.35, 103.82],
  ["Kuala Lumpur", "Malaysia", 3.14, 101.69], ["Jakarta", "Indonesia", -6.21, 106.85], ["Manila", "Philippines", 14.6, 120.98], ["Ulaanbaatar", "Mongolia", 47.89, 106.91],
  ["Tashkent", "Uzbekistan", 41.3, 69.24], ["Samarkand", "Uzbekistan", 39.65, 66.96], ["Almaty", "Kazakhstan", 43.24, 76.89], ["Tehran", "Iran", 35.69, 51.39],
  ["Baghdad", "Iraq", 33.31, 44.36], ["Riyadh", "Saudi Arabia", 24.71, 46.68], ["Mecca", "Saudi Arabia", 21.39, 39.86], ["Dubai", "United Arab Emirates", 25.2, 55.27],
  ["Doha", "Qatar", 25.29, 51.53], ["Tel Aviv", "Israel", 32.09, 34.78], ["Beirut", "Lebanon", 33.89, 35.5], ["Damascus", "Syria", 33.51, 36.28],
  ["Amman", "Jordan", 31.95, 35.93], ["Kabul", "Afghanistan", 34.53, 69.17], ["Colombo", "Sri Lanka", 6.93, 79.86], ["Yangon", "Myanmar", 16.87, 96.2],
  ["Phnom Penh", "Cambodia", 11.56, 104.92], ["Taipei", "Taiwan", 25.03, 121.57], ["Baku", "Azerbaijan", 40.41, 49.87], ["Tbilisi", "Georgia", 41.72, 44.83],
  ["Ankara", "Turkey", 39.93, 32.86], ["Vladivostok", "Russia", 43.12, 131.89, "asia"], ["Novosibirsk", "Russia", 55.01, 82.93, "asia"],
  // Europe
  ["London", "United Kingdom", 51.51, -0.13], ["Edinburgh", "United Kingdom", 55.95, -3.19], ["Manchester", "United Kingdom", 53.48, -2.24], ["Dublin", "Ireland", 53.35, -6.26],
  ["Paris", "France", 48.86, 2.35], ["Marseille", "France", 43.3, 5.37], ["Lyon", "France", 45.76, 4.84], ["Madrid", "Spain", 40.42, -3.7],
  ["Barcelona", "Spain", 41.39, 2.17], ["Seville", "Spain", 37.39, -5.98], ["Lisbon", "Portugal", 38.72, -9.14], ["Porto", "Portugal", 41.15, -8.61],
  ["Rome", "Italy", 41.9, 12.5], ["Milan", "Italy", 45.46, 9.19], ["Venice", "Italy", 45.44, 12.32], ["Naples", "Italy", 40.85, 14.27],
  ["Florence", "Italy", 43.77, 11.26], ["Berlin", "Germany", 52.52, 13.4], ["Munich", "Germany", 48.14, 11.58], ["Hamburg", "Germany", 53.55, 9.99],
  ["Frankfurt", "Germany", 50.11, 8.68], ["Amsterdam", "Netherlands", 52.37, 4.9], ["Brussels", "Belgium", 50.85, 4.35], ["Zurich", "Switzerland", 47.38, 8.54],
  ["Geneva", "Switzerland", 46.2, 6.14], ["Vienna", "Austria", 48.21, 16.37], ["Prague", "Czechia", 50.08, 14.44], ["Budapest", "Hungary", 47.5, 19.04],
  ["Warsaw", "Poland", 52.23, 21.01], ["Kraków", "Poland", 50.06, 19.94], ["Copenhagen", "Denmark", 55.68, 12.57], ["Stockholm", "Sweden", 59.33, 18.07],
  ["Oslo", "Norway", 59.91, 10.75], ["Helsinki", "Finland", 60.17, 24.94], ["Reykjavík", "Iceland", 64.15, -21.94], ["Athens", "Greece", 37.98, 23.73],
  ["Bucharest", "Romania", 44.43, 26.1], ["Sofia", "Bulgaria", 42.7, 23.32], ["Belgrade", "Serbia", 44.79, 20.45], ["Zagreb", "Croatia", 45.81, 15.98],
  ["Dubrovnik", "Croatia", 42.65, 18.09], ["Kyiv", "Ukraine", 50.45, 30.52], ["Moscow", "Russia", 55.76, 37.62], ["Saint Petersburg", "Russia", 59.93, 30.34],
  ["Minsk", "Belarus", 53.9, 27.56], ["Riga", "Latvia", 56.95, 24.11], ["Tallinn", "Estonia", 59.44, 24.75], ["Vilnius", "Lithuania", 54.69, 25.28],
  ["Istanbul", "Turkey", 41.01, 28.98, "europe"],
  // North America
  ["New York", "United States of America", 40.71, -74.01], ["Los Angeles", "United States of America", 34.05, -118.24], ["Chicago", "United States of America", 41.88, -87.63],
  ["Houston", "United States of America", 29.76, -95.37], ["Miami", "United States of America", 25.76, -80.19], ["San Francisco", "United States of America", 37.77, -122.42],
  ["Seattle", "United States of America", 47.61, -122.33], ["Washington, D.C.", "United States of America", 38.91, -77.04], ["Boston", "United States of America", 42.36, -71.06],
  ["New Orleans", "United States of America", 29.95, -90.07], ["Las Vegas", "United States of America", 36.17, -115.14], ["Denver", "United States of America", 39.74, -104.99],
  ["Atlanta", "United States of America", 33.75, -84.39], ["Honolulu", "United States of America", 21.31, -157.86], ["Anchorage", "United States of America", 61.22, -149.9],
  ["Toronto", "Canada", 43.65, -79.38], ["Montreal", "Canada", 45.5, -73.57], ["Vancouver", "Canada", 49.28, -123.12], ["Calgary", "Canada", 51.05, -114.07],
  ["Mexico City", "Mexico", 19.43, -99.13], ["Guadalajara", "Mexico", 20.67, -103.35], ["Cancún", "Mexico", 21.16, -86.85], ["Havana", "Cuba", 23.11, -82.37],
  ["Kingston", "Jamaica", 17.97, -76.79], ["Panama City", "Panama", 8.98, -79.52], ["San José", "Costa Rica", 9.93, -84.08], ["Guatemala City", "Guatemala", 14.63, -90.51],
  ["Port-au-Prince", "Haiti", 18.54, -72.34], ["Santo Domingo", "Dominican Rep.", 18.47, -69.9],
  // South America
  ["São Paulo", "Brazil", -23.55, -46.63], ["Rio de Janeiro", "Brazil", -22.91, -43.17], ["Brasília", "Brazil", -15.79, -47.88], ["Salvador", "Brazil", -12.97, -38.5],
  ["Manaus", "Brazil", -3.12, -60.02], ["Buenos Aires", "Argentina", -34.6, -58.38], ["Córdoba", "Argentina", -31.42, -64.18], ["Ushuaia", "Argentina", -54.8, -68.3],
  ["Santiago", "Chile", -33.45, -70.67], ["Valparaíso", "Chile", -33.05, -71.62], ["Lima", "Peru", -12.05, -77.04], ["Cusco", "Peru", -13.53, -71.97],
  ["Bogotá", "Colombia", 4.71, -74.07], ["Medellín", "Colombia", 6.24, -75.58], ["Cartagena", "Colombia", 10.39, -75.48], ["Quito", "Ecuador", -0.18, -78.47],
  ["Caracas", "Venezuela", 10.48, -66.9], ["La Paz", "Bolivia", -16.5, -68.15], ["Montevideo", "Uruguay", -34.9, -56.16], ["Asunción", "Paraguay", -25.26, -57.58],
  ["Georgetown", "Guyana", 6.8, -58.16], ["Paramaribo", "Suriname", 5.85, -55.2],
  // Oceania
  ["Sydney", "Australia", -33.87, 151.21], ["Melbourne", "Australia", -37.81, 144.96], ["Brisbane", "Australia", -27.47, 153.03], ["Perth", "Australia", -31.95, 115.86],
  ["Adelaide", "Australia", -34.93, 138.6], ["Darwin", "Australia", -12.46, 130.84], ["Canberra", "Australia", -35.28, 149.13], ["Hobart", "Australia", -42.88, 147.33],
  ["Alice Springs", "Australia", -23.7, 133.88], ["Auckland", "New Zealand", -36.85, 174.76], ["Wellington", "New Zealand", -41.29, 174.78],
  ["Christchurch", "New Zealand", -43.53, 172.64], ["Queenstown", "New Zealand", -45.03, 168.66], ["Port Moresby", "Papua New Guinea", -9.44, 147.18], ["Suva", "Fiji", -18.14, 178.44],
];

export const BUILDINGS: readonly Spot[] = [
  // Europe
  ["Eiffel Tower", "France", 48.858, 2.294], ["The Louvre", "France", 48.861, 2.336], ["Notre-Dame de Paris", "France", 48.853, 2.35], ["Palace of Versailles", "France", 48.805, 2.12],
  ["Mont-Saint-Michel", "France", 48.636, -1.511], ["Big Ben", "United Kingdom", 51.501, -0.125], ["Tower Bridge", "United Kingdom", 51.505, -0.075],
  ["Buckingham Palace", "United Kingdom", 51.501, -0.142], ["Stonehenge", "United Kingdom", 51.179, -1.826], ["Edinburgh Castle", "United Kingdom", 55.949, -3.2],
  ["The Colosseum", "Italy", 41.89, 12.492], ["Leaning Tower of Pisa", "Italy", 43.723, 10.397], ["St Mark's Basilica", "Italy", 45.434, 12.34], ["Florence Cathedral", "Italy", 43.773, 11.256],
  ["St. Peter's Basilica", "Vatican", 41.902, 12.454], ["Sagrada Família", "Spain", 41.404, 2.174], ["The Alhambra", "Spain", 37.176, -3.588],
  ["Guggenheim Museum Bilbao", "Spain", 43.269, -2.934], ["Brandenburg Gate", "Germany", 52.516, 13.378], ["Neuschwanstein Castle", "Germany", 47.558, 10.75],
  ["Cologne Cathedral", "Germany", 50.941, 6.958], ["The Acropolis", "Greece", 37.972, 23.726], ["Hagia Sophia", "Turkey", 41.009, 28.98, "europe"],
  ["Saint Basil's Cathedral", "Russia", 55.753, 37.623], ["The Winter Palace", "Russia", 59.94, 30.314], ["The Atomium", "Belgium", 50.895, 4.342],
  ["Anne Frank House", "Netherlands", 52.375, 4.884], ["Charles Bridge", "Czechia", 50.087, 14.411], ["Hungarian Parliament Building", "Hungary", 47.507, 19.046],
  ["Schönbrunn Palace", "Austria", 48.185, 16.312], ["Belém Tower", "Portugal", 38.692, -9.216], ["The Little Mermaid statue", "Denmark", 55.693, 12.599],
  // Asia
  ["Taj Mahal", "India", 27.175, 78.042], ["The Golden Temple", "India", 31.62, 74.877], ["The Great Wall at Badaling", "China", 40.36, 116.02], ["The Forbidden City", "China", 39.916, 116.397],
  ["The Terracotta Army", "China", 34.385, 109.279], ["Potala Palace", "China", 29.658, 91.117], ["Oriental Pearl Tower", "China", 31.24, 121.5],
  ["Burj Khalifa", "United Arab Emirates", 25.197, 55.274], ["Petra", "Jordan", 30.329, 35.444], ["Angkor Wat", "Cambodia", 13.412, 103.867],
  ["Petronas Towers", "Malaysia", 3.158, 101.712], ["Marina Bay Sands", "Singapore", 1.283, 103.861], ["Borobudur", "Indonesia", -7.608, 110.204],
  ["Tokyo Skytree", "Japan", 35.71, 139.811], ["Fushimi Inari Shrine", "Japan", 34.967, 135.773], ["Himeji Castle", "Japan", 34.839, 134.694],
  ["Hiroshima Peace Memorial", "Japan", 34.395, 132.454], ["Shwedagon Pagoda", "Myanmar", 16.798, 96.15], ["Taipei 101", "Taiwan", 25.034, 121.565],
  ["Gyeongbokgung Palace", "South Korea", 37.58, 126.977], ["The Registan", "Uzbekistan", 39.655, 66.975], ["The Kaaba", "Saudi Arabia", 21.4225, 39.826],
  ["Wat Arun", "Thailand", 13.744, 100.489], ["Persepolis", "Iran", 29.935, 52.891],
  // Africa
  ["The Great Pyramid of Giza", "Egypt", 29.979, 31.134], ["Abu Simbel", "Egypt", 22.337, 31.626], ["Karnak Temple", "Egypt", 25.719, 32.657],
  ["Bibliotheca Alexandrina", "Egypt", 31.209, 29.909], ["Hassan II Mosque", "Morocco", 33.608, -7.633], ["The Great Mosque of Djenné", "Mali", 13.905, -4.555],
  ["The rock-hewn churches of Lalibela", "Ethiopia", 12.032, 39.043], ["Great Zimbabwe", "Zimbabwe", -20.267, 30.933], ["Robben Island prison", "South Africa", -33.807, 18.371],
  ["Leptis Magna", "Libya", 32.638, 14.29],
  // North America
  ["Statue of Liberty", "United States of America", 40.689, -74.045], ["Empire State Building", "United States of America", 40.748, -73.986],
  ["The White House", "United States of America", 38.898, -77.037], ["Golden Gate Bridge", "United States of America", 37.82, -122.478],
  ["The Hollywood Sign", "United States of America", 34.134, -118.322], ["Space Needle", "United States of America", 47.62, -122.349],
  ["Gateway Arch", "United States of America", 38.625, -90.185], ["Mount Rushmore", "United States of America", 43.879, -103.459],
  ["Hoover Dam", "United States of America", 36.016, -114.738], ["Alcatraz", "United States of America", 37.827, -122.423],
  ["Willis Tower", "United States of America", 41.879, -87.636], ["Kennedy Space Center", "United States of America", 28.573, -80.649],
  ["CN Tower", "Canada", 43.643, -79.387], ["Château Frontenac", "Canada", 46.812, -71.205], ["Chichén Itzá", "Mexico", 20.684, -88.568],
  ["The Pyramid of the Sun at Teotihuacan", "Mexico", 19.692, -98.844], ["The Miraflores Locks of the Panama Canal", "Panama", 8.997, -79.591],
  // South America
  ["Christ the Redeemer", "Brazil", -22.952, -43.211], ["Maracanã Stadium", "Brazil", -22.912, -43.23], ["The Cathedral of Brasília", "Brazil", -15.798, -47.875],
  ["Teatro Amazonas", "Brazil", -3.13, -60.023], ["Machu Picchu", "Peru", -13.163, -72.545], ["The Nazca Lines", "Peru", -14.739, -75.13],
  ["The Obelisk of Buenos Aires", "Argentina", -34.604, -58.382], ["Las Lajas Sanctuary", "Colombia", 0.805, -77.586],
  ["The Salt Cathedral of Zipaquirá", "Colombia", 5.019, -74.009], ["La Moneda Palace", "Chile", -33.443, -70.654], ["Tiwanaku", "Bolivia", -16.555, -68.673],
  // Oceania
  ["Sydney Opera House", "Australia", -33.857, 151.215], ["Sydney Harbour Bridge", "Australia", -33.852, 151.211], ["Melbourne Cricket Ground", "Australia", -37.82, 144.983],
  ["Parliament House in Canberra", "Australia", -35.308, 149.124], ["The Royal Exhibition Building", "Australia", -37.805, 144.972],
  ["Sky Tower", "New Zealand", -36.848, 174.762], ["The Hobbiton film set", "New Zealand", -37.872, 175.683], ["The Beehive", "New Zealand", -41.278, 174.777],
];

export const EVENTS: readonly Happening[] = [
  // Europe
  ["The storming of the Bastille", "1789", "France", 48.853, 2.369], ["The Battle of Waterloo", "1815", "Belgium", 50.68, 4.412],
  ["The D-Day landings", "1944", "France", 49.37, -0.88], ["The signing of the Treaty of Versailles", "1919", "France", 48.805, 2.12],
  ["The fall of the Berlin Wall", "1989", "Germany", 52.516, 13.377], ["Luther posts his 95 theses", "1517", "Germany", 51.866, 12.644],
  ["The Nuremberg trials", "1945–46", "Germany", 49.454, 11.048], ["Gutenberg prints his Bible", "about 1455", "Germany", 50.0, 8.271],
  ["The eruption that buried Pompeii", "AD 79", "Italy", 40.751, 14.487], ["The assassination of Julius Caesar", "44 BC", "Italy", 41.895, 12.477],
  ["The sealing of Magna Carta", "1215", "United Kingdom", 51.444, -0.565], ["The Great Fire of London", "1666", "United Kingdom", 51.51, -0.086],
  ["The Battle of Hastings", "1066", "United Kingdom", 50.914, 0.487], ["The Beatles' rooftop concert", "1969", "United Kingdom", 51.51, -0.14],
  ["The Titanic sets sail", "1912", "United Kingdom", 50.9, -1.4], ["The Chernobyl disaster", "1986", "Ukraine", 51.389, 30.099],
  ["The assassination of Archduke Franz Ferdinand", "1914", "Bosnia and Herz.", 43.858, 18.429], ["The Battle of Stalingrad", "1942–43", "Russia", 48.708, 44.515],
  ["The first modern Olympic Games", "1896", "Greece", 37.968, 23.741], ["The Battle of Marathon", "490 BC", "Greece", 38.118, 23.978],
  ["The Battle of Thermopylae", "480 BC", "Greece", 38.796, 22.536], ["The great Lisbon earthquake", "1755", "Portugal", 38.72, -9.14],
  ["The fall of Constantinople", "1453", "Turkey", 41.01, 28.98, "europe"],
  // North America
  ["The signing of the Declaration of Independence", "1776", "United States of America", 39.949, -75.15],
  ["The Wright brothers' first powered flight", "1903", "United States of America", 36.014, -75.668],
  ["The assassination of John F. Kennedy", "1963", "United States of America", 32.779, -96.808], ["The Battle of Gettysburg", "1863", "United States of America", 39.811, -77.225],
  ["The Boston Tea Party", "1773", "United States of America", 42.352, -71.051], ["The Woodstock festival", "1969", "United States of America", 41.701, -74.88],
  ["The launch of Apollo 11", "1969", "United States of America", 28.608, -80.604],
  ["Martin Luther King Jr.'s “I Have a Dream” speech", "1963", "United States of America", 38.889, -77.05],
  ["The attack on Pearl Harbor", "1941", "United States of America", 21.365, -157.95], ["The Great Chicago Fire", "1871", "United States of America", 41.87, -87.64],
  ["The great San Francisco earthquake", "1906", "United States of America", 37.77, -122.42],
  ["Gold is found at Sutter's Mill, starting the California Gold Rush", "1848", "United States of America", 38.803, -120.892],
  ["The Trinity test, the first nuclear explosion", "1945", "United States of America", 33.677, -106.475],
  ["The Salem witch trials", "1692", "United States of America", 42.52, -70.9], ["The Battle of the Alamo", "1836", "United States of America", 29.426, -98.486],
  ["The fall of Tenochtitlan", "1521", "Mexico", 19.433, -99.133], ["The asteroid impact that ended the dinosaurs", "66 million years ago", "Mexico", 21.29, -89.6],
  ["Soviet missiles are placed, starting the Cuban Missile Crisis", "1962", "Cuba", 22.8, -83.0], ["The Klondike Gold Rush", "1896", "Canada", 64.06, -139.43],
  // Asia
  ["The atomic bombing of Hiroshima", "1945", "Japan", 34.395, 132.454], ["The Fukushima nuclear accident", "2011", "Japan", 37.421, 141.033],
  ["The Battle of Sekigahara", "1600", "Japan", 35.37, 136.46], ["The Tiananmen Square protests", "1989", "China", 39.905, 116.398],
  ["The handover of Hong Kong", "1997", "Hong Kong", 22.283, 114.173], ["The fall of Saigon", "1975", "Vietnam", 10.777, 106.695],
  ["Gandhi's Salt March reaches the sea", "1930", "India", 20.95, 72.9], ["The Bhopal gas disaster", "1984", "India", 23.281, 77.41],
  ["The first ascent of Mount Everest", "1953", "Nepal", 27.988, 86.925], ["The Mongol sack of Baghdad", "1258", "Iraq", 33.34, 44.4],
  ["The Tunguska explosion", "1908", "Russia", 60.886, 101.894, "asia"], ["The launch of Sputnik", "1957", "Kazakhstan", 45.92, 63.342],
  ["The signing of the Korean armistice", "1953", "North Korea", 37.961, 126.665],
  // Africa
  ["Nelson Mandela walks free from prison", "1990", "South Africa", -33.73, 18.99], ["The Battle of Isandlwana", "1879", "South Africa", -28.359, 30.652],
  ["The Soweto uprising", "1976", "South Africa", -26.24, 27.91], ["The first human heart transplant", "1967", "South Africa", -33.941, 18.462],
  ["The discovery of Tutankhamun's tomb", "1922", "Egypt", 25.74, 32.601], ["The Battle of El Alamein", "1942", "Egypt", 30.83, 28.95],
  ["The opening of the Suez Canal", "1869", "Egypt", 30.59, 32.27], ["The Aswan High Dam is finished", "1970", "Egypt", 23.97, 32.878],
  ["The Battle of Adwa", "1896", "Ethiopia", 14.16, 38.9], ["The fossil “Lucy” is found", "1974", "Ethiopia", 11.1, 40.58],
  ["The Rumble in the Jungle", "1974", "Dem. Rep. Congo", -4.33, 15.31],
  // South America
  ["The rediscovery of Machu Picchu", "1911", "Peru", -13.163, -72.545], ["The capture of the Inca emperor Atahualpa", "1532", "Peru", -7.16, -78.51],
  ["Uruguay's shock World Cup win at the Maracanã", "1950", "Brazil", -22.912, -43.23], ["Brasília becomes the capital", "1960", "Brazil", -15.79, -47.88],
  ["The rescue of 33 trapped miners", "2010", "Chile", -27.16, -70.5], ["The strongest earthquake ever recorded", "1960", "Chile", -39.81, -73.25],
  ["The capture of Che Guevara", "1967", "Bolivia", -18.795, -64.21], ["The first World Cup final", "1930", "Uruguay", -34.894, -56.153],
  ["Bolívar's victory at the Battle of Boyacá", "1819", "Colombia", 5.45, -73.43],
  // Oceania
  ["The First Fleet lands at Sydney Cove", "1788", "Australia", -33.86, 151.21], ["Captain Cook lands at Botany Bay", "1770", "Australia", -34.0, 151.22],
  ["The Eureka Stockade", "1854", "Australia", -37.565, 143.884], ["The Sydney Olympics", "2000", "Australia", -33.847, 151.063],
  ["The Melbourne Olympics", "1956", "Australia", -37.82, 144.98], ["Cyclone Tracy hits Darwin", "1974", "Australia", -12.46, 130.84],
  ["The signing of the Treaty of Waitangi", "1840", "New Zealand", -35.266, 174.08], ["The Christchurch earthquake", "2011", "New Zealand", -43.58, 172.68],
  ["The sinking of the Rainbow Warrior", "1985", "New Zealand", -36.84, 174.77], ["Women win the vote, a world first", "1893", "New Zealand", -41.28, 174.78],
];

export const PEOPLE: readonly Person[] = [
  // Europe
  ["William Shakespeare", "Playwright", "United Kingdom"], ["Isaac Newton", "Physicist", "United Kingdom"], ["Charles Darwin", "Naturalist", "United Kingdom"],
  ["Queen Victoria", "Monarch", "United Kingdom"], ["Paul McCartney", "Musician", "United Kingdom"], ["Adele", "Singer", "United Kingdom"], ["J. K. Rowling", "Author", "United Kingdom"],
  ["Napoleon Bonaparte", "Emperor", "France"], ["Joan of Arc", "Military leader and saint", "France"], ["Claude Monet", "Painter", "France"],
  ["Coco Chanel", "Fashion designer", "France"], ["Zinedine Zidane", "Footballer", "France"], ["Leonardo da Vinci", "Artist and inventor", "Italy"],
  ["Galileo Galilei", "Astronomer", "Italy"], ["Michelangelo", "Sculptor and painter", "Italy"], ["Dante Alighieri", "Poet", "Italy"], ["Luciano Pavarotti", "Opera singer", "Italy"],
  ["Ludwig van Beethoven", "Composer", "Germany"], ["Albert Einstein", "Physicist", "Germany"], ["Johann Sebastian Bach", "Composer", "Germany"], ["Angela Merkel", "Chancellor", "Germany"],
  ["Wolfgang Amadeus Mozart", "Composer", "Austria"], ["Arnold Schwarzenegger", "Actor and bodybuilder", "Austria"], ["Pablo Picasso", "Painter", "Spain"],
  ["Salvador Dalí", "Painter", "Spain"], ["Rafael Nadal", "Tennis player", "Spain"], ["Miguel de Cervantes", "Author of Don Quixote", "Spain"],
  ["Cristiano Ronaldo", "Footballer", "Portugal"], ["Vincent van Gogh", "Painter", "Netherlands"], ["Rembrandt", "Painter", "Netherlands"],
  ["Hans Christian Andersen", "Writer of fairy tales", "Denmark"], ["Greta Thunberg", "Climate activist", "Sweden"], ["Alfred Nobel", "Inventor of dynamite", "Sweden"],
  ["Edvard Munch", "Painter of The Scream", "Norway"], ["Roald Amundsen", "Polar explorer", "Norway"], ["Björk", "Singer", "Iceland"],
  ["Marie Curie", "Physicist and chemist", "Poland"], ["Frédéric Chopin", "Composer", "Poland"], ["Nicolaus Copernicus", "Astronomer", "Poland"],
  ["Pope John Paul II", "Pope", "Poland"], ["Leo Tolstoy", "Novelist", "Russia"], ["Pyotr Tchaikovsky", "Composer", "Russia"], ["Yuri Gagarin", "First person in space", "Russia"],
  ["Fyodor Dostoevsky", "Novelist", "Russia"], ["Socrates", "Philosopher", "Greece"], ["Alexander the Great", "King and conqueror", "Greece"],
  ["Novak Djokovic", "Tennis player", "Serbia"], ["Roger Federer", "Tennis player", "Switzerland"], ["Audrey Hepburn", "Actress", "Belgium"],
  ["Bono", "Singer of U2", "Ireland"], ["Oscar Wilde", "Playwright", "Ireland"], ["Franz Kafka", "Novelist", "Czechia"], ["Luka Modrić", "Footballer", "Croatia"],
  ["Ernő Rubik", "Inventor of the Rubik's Cube", "Hungary"], ["Mother Teresa", "Nun and missionary", "Macedonia"], ["Volodymyr Zelenskyy", "President", "Ukraine"],
  // Asia
  ["Mahatma Gandhi", "Independence leader", "India"], ["Rabindranath Tagore", "Poet", "India"], ["Sachin Tendulkar", "Cricketer", "India"],
  ["Siddhartha Gautama, the Buddha", "Founder of Buddhism", "Nepal"], ["Confucius", "Philosopher", "China"], ["Mao Zedong", "Revolutionary leader", "China"],
  ["Yao Ming", "Basketball player", "China"], ["Jackie Chan", "Actor and martial artist", "Hong Kong"], ["Akira Kurosawa", "Film director", "Japan"],
  ["Hayao Miyazaki", "Animator", "Japan"], ["Naomi Osaka", "Tennis player", "Japan"], ["Genghis Khan", "Founder of the Mongol Empire", "Mongolia"],
  ["Malala Yousafzai", "Education activist", "Pakistan"], ["Ho Chi Minh", "Revolutionary leader", "Vietnam"], ["Manny Pacquiao", "Boxer", "Philippines"],
  ["Bong Joon-ho", "Film director", "South Korea"], ["Aung San Suu Kyi", "Politician", "Myanmar"], ["Avicenna (Ibn Sina)", "Physician and philosopher", "Uzbekistan"],
  ["Omar Khayyam", "Poet and mathematician", "Iran"], ["Saladin", "Sultan", "Iraq"], ["Sukarno", "First president of his country", "Indonesia"],
  ["Lee Kuan Yew", "First prime minister of his country", "Singapore"], ["Muhammad Yunus", "Banker to the poor", "Bangladesh"],
  // Africa
  ["Nelson Mandela", "President and anti-apartheid leader", "South Africa"], ["Desmond Tutu", "Archbishop", "South Africa"], ["Elon Musk", "Businessman", "South Africa"],
  ["Trevor Noah", "Comedian", "South Africa"], ["Charlize Theron", "Actress", "South Africa"], ["Miriam Makeba", "Singer", "South Africa"],
  ["Cleopatra", "Queen", "Egypt"], ["Mohamed Salah", "Footballer", "Egypt"], ["Kofi Annan", "UN Secretary-General", "Ghana"], ["Haile Selassie", "Emperor", "Ethiopia"],
  ["Haile Gebrselassie", "Distance runner", "Ethiopia"], ["Wangari Maathai", "Environmentalist", "Kenya"], ["Eliud Kipchoge", "Marathon runner", "Kenya"],
  ["Chinua Achebe", "Novelist", "Nigeria"], ["Fela Kuti", "Musician", "Nigeria"], ["Didier Drogba", "Footballer", "Côte d'Ivoire"], ["Sadio Mané", "Footballer", "Senegal"],
  ["George Weah", "Footballer and president", "Liberia"], ["Samuel Eto'o", "Footballer", "Cameroon"], ["Patrice Lumumba", "Independence leader", "Dem. Rep. Congo"],
  ["Julius Nyerere", "First president of his country", "Tanzania"], ["Freddie Mercury", "Singer of Queen", "Tanzania"], ["Albert Camus", "Novelist", "Algeria"],
  ["Yves Saint Laurent", "Fashion designer", "Algeria"], ["Muammar Gaddafi", "Ruler", "Libya"], ["Idi Amin", "Dictator", "Uganda"], ["Paul Kagame", "President", "Rwanda"],
  ["Robert Mugabe", "President", "Zimbabwe"],
  // North America
  ["George Washington", "First president", "United States of America"], ["Abraham Lincoln", "President", "United States of America"],
  ["Martin Luther King Jr.", "Civil rights leader", "United States of America"], ["Elvis Presley", "Singer", "United States of America"],
  ["Marilyn Monroe", "Actress", "United States of America"], ["Muhammad Ali", "Boxer", "United States of America"], ["Michael Jordan", "Basketball player", "United States of America"],
  ["Beyoncé", "Singer", "United States of America"], ["Walt Disney", "Animator", "United States of America"], ["Neil Armstrong", "First person on the Moon", "United States of America"],
  ["Serena Williams", "Tennis player", "United States of America"], ["Taylor Swift", "Singer", "United States of America"], ["Steve Jobs", "Co-founder of Apple", "United States of America"],
  ["Justin Bieber", "Singer", "Canada"], ["Céline Dion", "Singer", "Canada"], ["Wayne Gretzky", "Ice hockey player", "Canada"], ["Drake", "Rapper", "Canada"],
  ["Margaret Atwood", "Novelist", "Canada"], ["Frida Kahlo", "Painter", "Mexico"], ["Diego Rivera", "Muralist", "Mexico"], ["Salma Hayek", "Actress", "Mexico"],
  ["Guillermo del Toro", "Film director", "Mexico"], ["Fidel Castro", "Revolutionary leader", "Cuba"], ["Celia Cruz", "Singer", "Cuba"], ["Bob Marley", "Reggae musician", "Jamaica"],
  ["Usain Bolt", "Sprinter", "Jamaica"], ["Rihanna", "Singer", "Barbados"], ["Toussaint Louverture", "Leader of a slave revolution", "Haiti"], ["Rubén Blades", "Salsa singer", "Panama"],
  // South America
  ["Pelé", "Footballer", "Brazil"], ["Neymar", "Footballer", "Brazil"], ["Ayrton Senna", "Racing driver", "Brazil"], ["Gisele Bündchen", "Model", "Brazil"],
  ["Oscar Niemeyer", "Architect", "Brazil"], ["Diego Maradona", "Footballer", "Argentina"], ["Lionel Messi", "Footballer", "Argentina"],
  ["Che Guevara", "Revolutionary", "Argentina"], ["Pope Francis", "Pope", "Argentina"], ["Eva Perón", "First lady", "Argentina"], ["Jorge Luis Borges", "Writer", "Argentina"],
  ["Gabriel García Márquez", "Novelist", "Colombia"], ["Shakira", "Singer", "Colombia"], ["Pablo Neruda", "Poet", "Chile"], ["Simón Bolívar", "Liberator", "Venezuela"],
  ["Mario Vargas Llosa", "Novelist", "Peru"], ["Luis Suárez", "Footballer", "Uruguay"], ["Evo Morales", "President", "Bolivia"],
  // Oceania
  ["Hugh Jackman", "Actor", "Australia"], ["Cate Blanchett", "Actress", "Australia"], ["Steve Irwin", "Wildlife presenter", "Australia"], ["Kylie Minogue", "Singer", "Australia"],
  ["Chris Hemsworth", "Actor", "Australia"], ["Donald Bradman", "Cricketer", "Australia"], ["Cathy Freeman", "Sprinter", "Australia"],
  ["Edmund Hillary", "Mountaineer", "New Zealand"], ["Peter Jackson", "Film director", "New Zealand"], ["Lorde", "Singer", "New Zealand"],
  ["Taika Waititi", "Film director", "New Zealand"], ["Ernest Rutherford", "Physicist", "New Zealand"], ["Jonah Lomu", "Rugby player", "New Zealand"],
  ["Russell Crowe", "Actor", "New Zealand"],
];
