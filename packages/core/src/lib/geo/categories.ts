import type { Spot } from "./places.js";

/**
 * More of what Pinpoint asks for: capitals, natural features, food and drink, and animals. Written for this
 * game. Countries are named as the outline data names them (see countries.ts).
 *
 * Left out on purpose, as in places.ts: anything the game would have to rule on. So no capital that is
 * disputed or shared between cities (Jerusalem, Bolivia's two), no dish whose home is argued over (hummus,
 * baklava, borscht), and no feature in disputed land (K2). A dish or an animal that belongs to several
 * countries lists them all, and a pin in any of them counts.
 *
 * The animals' countries are where each lives in the wild today, to the best of my knowledge. They are a
 * simplification (ranges don't follow borders) and need a review, like everything here.
 */

/** [capital, country, latitude, longitude] */
export const CAPITALS: readonly Spot[] = [
  // Africa
  ["Algiers", "Algeria", 36.75, 3.06], ["Luanda", "Angola", -8.84, 13.23], ["Porto-Novo", "Benin", 6.5, 2.6], ["Gaborone", "Botswana", -24.65, 25.91],
  ["Ouagadougou", "Burkina Faso", 12.37, -1.52], ["Gitega", "Burundi", -3.43, 29.93], ["Yaoundé", "Cameroon", 3.87, 11.52], ["Bangui", "Central African Rep.", 4.39, 18.56],
  ["N'Djamena", "Chad", 12.13, 15.06], ["Brazzaville", "Congo", -4.27, 15.28], ["Kinshasa", "Dem. Rep. Congo", -4.44, 15.27], ["Yamoussoukro", "Côte d'Ivoire", 6.83, -5.29],
  ["Djibouti City", "Djibouti", 11.59, 43.15], ["Cairo", "Egypt", 30.04, 31.24], ["Asmara", "Eritrea", 15.32, 38.93], ["Mbabane", "eSwatini", -26.31, 31.14],
  ["Addis Ababa", "Ethiopia", 9.03, 38.74], ["Libreville", "Gabon", 0.42, 9.47], ["Banjul", "Gambia", 13.45, -16.58], ["Accra", "Ghana", 5.6, -0.19],
  ["Conakry", "Guinea", 9.64, -13.58], ["Bissau", "Guinea-Bissau", 11.86, -15.6], ["Nairobi", "Kenya", -1.29, 36.82], ["Maseru", "Lesotho", -29.31, 27.48],
  ["Monrovia", "Liberia", 6.3, -10.8], ["Tripoli", "Libya", 32.89, 13.19], ["Antananarivo", "Madagascar", -18.88, 47.51], ["Lilongwe", "Malawi", -13.96, 33.77],
  ["Bamako", "Mali", 12.64, -8.0], ["Nouakchott", "Mauritania", 18.08, -15.98], ["Rabat", "Morocco", 34.02, -6.84], ["Maputo", "Mozambique", -25.97, 32.57],
  ["Windhoek", "Namibia", -22.56, 17.08], ["Niamey", "Niger", 13.51, 2.13], ["Abuja", "Nigeria", 9.06, 7.49], ["Kigali", "Rwanda", -1.95, 30.06],
  ["Dakar", "Senegal", 14.72, -17.47], ["Freetown", "Sierra Leone", 8.47, -13.23], ["Mogadishu", "Somalia", 2.05, 45.32], ["Pretoria", "South Africa", -25.75, 28.19],
  ["Juba", "S. Sudan", 4.85, 31.58], ["Khartoum", "Sudan", 15.5, 32.56], ["Dodoma", "Tanzania", -6.16, 35.75], ["Lomé", "Togo", 6.13, 1.22],
  ["Tunis", "Tunisia", 36.81, 10.18], ["Kampala", "Uganda", 0.35, 32.58], ["Lusaka", "Zambia", -15.39, 28.32], ["Harare", "Zimbabwe", -17.83, 31.05],
  // Asia
  ["Kabul", "Afghanistan", 34.53, 69.17], ["Yerevan", "Armenia", 40.18, 44.51], ["Baku", "Azerbaijan", 40.41, 49.87], ["Dhaka", "Bangladesh", 23.81, 90.41],
  ["Thimphu", "Bhutan", 27.47, 89.64], ["Phnom Penh", "Cambodia", 11.56, 104.92], ["Beijing", "China", 39.9, 116.4], ["Tbilisi", "Georgia", 41.72, 44.83],
  ["New Delhi", "India", 28.61, 77.21], ["Jakarta", "Indonesia", -6.21, 106.85], ["Tehran", "Iran", 35.69, 51.39], ["Baghdad", "Iraq", 33.31, 44.36],
  ["Tokyo", "Japan", 35.68, 139.69], ["Amman", "Jordan", 31.95, 35.93], ["Astana", "Kazakhstan", 51.17, 71.43], ["Kuwait City", "Kuwait", 29.38, 47.98],
  ["Bishkek", "Kyrgyzstan", 42.87, 74.59], ["Vientiane", "Laos", 17.97, 102.63], ["Beirut", "Lebanon", 33.89, 35.5], ["Kuala Lumpur", "Malaysia", 3.14, 101.69],
  ["Ulaanbaatar", "Mongolia", 47.89, 106.91], ["Naypyidaw", "Myanmar", 19.76, 96.08], ["Kathmandu", "Nepal", 27.72, 85.32], ["Pyongyang", "North Korea", 39.02, 125.75],
  ["Muscat", "Oman", 23.59, 58.41], ["Islamabad", "Pakistan", 33.69, 73.05], ["Manila", "Philippines", 14.6, 120.98], ["Doha", "Qatar", 25.29, 51.53],
  ["Riyadh", "Saudi Arabia", 24.71, 46.68], ["Seoul", "South Korea", 37.57, 126.98], ["Sri Jayawardenepura Kotte", "Sri Lanka", 6.89, 79.9], ["Damascus", "Syria", 33.51, 36.28],
  ["Dushanbe", "Tajikistan", 38.56, 68.77], ["Bangkok", "Thailand", 13.76, 100.5], ["Dili", "Timor-Leste", -8.56, 125.57], ["Ashgabat", "Turkmenistan", 37.96, 58.33],
  ["Abu Dhabi", "United Arab Emirates", 24.45, 54.38], ["Tashkent", "Uzbekistan", 41.3, 69.24], ["Hanoi", "Vietnam", 21.03, 105.85], ["Sanaa", "Yemen", 15.37, 44.19],
  ["Ankara", "Turkey", 39.93, 32.86],
  // Europe
  ["Tirana", "Albania", 41.33, 19.82], ["Vienna", "Austria", 48.21, 16.37], ["Minsk", "Belarus", 53.9, 27.57], ["Brussels", "Belgium", 50.85, 4.35],
  ["Sarajevo", "Bosnia and Herz.", 43.86, 18.41], ["Sofia", "Bulgaria", 42.7, 23.32], ["Zagreb", "Croatia", 45.81, 15.98], ["Nicosia", "Cyprus", 35.17, 33.36],
  ["Prague", "Czechia", 50.08, 14.44], ["Copenhagen", "Denmark", 55.68, 12.57], ["Tallinn", "Estonia", 59.44, 24.75], ["Helsinki", "Finland", 60.17, 24.94],
  ["Paris", "France", 48.86, 2.35], ["Berlin", "Germany", 52.52, 13.4], ["Athens", "Greece", 37.98, 23.73], ["Budapest", "Hungary", 47.5, 19.04],
  ["Reykjavík", "Iceland", 64.15, -21.94], ["Dublin", "Ireland", 53.35, -6.26], ["Rome", "Italy", 41.9, 12.5], ["Riga", "Latvia", 56.95, 24.11],
  ["Vilnius", "Lithuania", 54.69, 25.28], ["Luxembourg City", "Luxembourg", 49.61, 6.13], ["Chișinău", "Moldova", 47.01, 28.86], ["Podgorica", "Montenegro", 42.44, 19.26],
  ["Amsterdam", "Netherlands", 52.37, 4.9], ["Skopje", "Macedonia", 42.0, 21.43], ["Oslo", "Norway", 59.91, 10.75], ["Warsaw", "Poland", 52.23, 21.01],
  ["Lisbon", "Portugal", 38.72, -9.14], ["Bucharest", "Romania", 44.43, 26.1], ["Belgrade", "Serbia", 44.79, 20.45], ["Bratislava", "Slovakia", 48.15, 17.11],
  ["Ljubljana", "Slovenia", 46.06, 14.51], ["Madrid", "Spain", 40.42, -3.7], ["Stockholm", "Sweden", 59.33, 18.07], ["Bern", "Switzerland", 46.95, 7.45],
  ["Kyiv", "Ukraine", 50.45, 30.52], ["London", "United Kingdom", 51.51, -0.13], ["Moscow", "Russia", 55.76, 37.62],
  // North America
  ["Nassau", "Bahamas", 25.05, -77.35], ["Belmopan", "Belize", 17.25, -88.77], ["Ottawa", "Canada", 45.42, -75.7], ["San José", "Costa Rica", 9.93, -84.08],
  ["Havana", "Cuba", 23.11, -82.37], ["Santo Domingo", "Dominican Rep.", 18.49, -69.93], ["San Salvador", "El Salvador", 13.69, -89.22],
  ["Guatemala City", "Guatemala", 14.63, -90.51], ["Port-au-Prince", "Haiti", 18.54, -72.34], ["Tegucigalpa", "Honduras", 14.07, -87.19],
  ["Kingston", "Jamaica", 17.97, -76.79], ["Mexico City", "Mexico", 19.43, -99.13], ["Managua", "Nicaragua", 12.11, -86.24], ["Panama City", "Panama", 8.98, -79.52],
  ["Port of Spain", "Trinidad and Tobago", 10.65, -61.51], ["Washington, D.C.", "United States of America", 38.9, -77.04],
  // South America
  ["Buenos Aires", "Argentina", -34.6, -58.38], ["Brasília", "Brazil", -15.79, -47.88], ["Santiago", "Chile", -33.45, -70.67], ["Bogotá", "Colombia", 4.71, -74.07],
  ["Quito", "Ecuador", -0.18, -78.47], ["Georgetown", "Guyana", 6.8, -58.16], ["Asunción", "Paraguay", -25.26, -57.58], ["Lima", "Peru", -12.05, -77.04],
  ["Paramaribo", "Suriname", 5.85, -55.2], ["Montevideo", "Uruguay", -34.9, -56.16], ["Caracas", "Venezuela", 10.48, -66.9],
  // Oceania
  ["Canberra", "Australia", -35.28, 149.13], ["Suva", "Fiji", -18.14, 178.44], ["Wellington", "New Zealand", -41.29, 174.78], ["Port Moresby", "Papua New Guinea", -9.44, 147.18],
  ["Honiara", "Solomon Is.", -9.43, 159.95], ["Apia", "Samoa", -13.83, -171.77], ["Nukuʻalofa", "Tonga", -21.14, -175.2], ["Port Vila", "Vanuatu", -17.73, 168.32],
];

/** Mountains, volcanoes, falls, lakes, canyons and coasts. [name, country, latitude, longitude, continent?] */
export const NATURE: readonly Spot[] = [
  // Africa
  ["Mount Kilimanjaro", "Tanzania", -3.07, 37.35], ["Victoria Falls", "Zimbabwe", -17.93, 25.86], ["Table Mountain", "South Africa", -33.96, 18.41],
  ["The Okavango Delta", "Botswana", -19.3, 22.9], ["Ngorongoro Crater", "Tanzania", -3.17, 35.59], ["Mount Kenya", "Kenya", -0.15, 37.31],
  ["The dunes of Sossusvlei", "Namibia", -24.73, 15.29], ["Mount Nyiragongo", "Dem. Rep. Congo", -1.52, 29.25], ["The Avenue of the Baobabs", "Madagascar", -20.25, 44.42],
  ["The Cape of Good Hope", "South Africa", -34.36, 18.47], ["Erta Ale lava lake", "Ethiopia", 13.6, 40.67], ["Fish River Canyon", "Namibia", -27.6, 17.6],
  ["The Serengeti plains", "Tanzania", -2.33, 34.83], ["Mount Toubkal", "Morocco", 31.06, -7.92], ["Lake Assal", "Djibouti", 11.66, 42.41],
  ["Lake Nakuru", "Kenya", -0.37, 36.09],
  // Asia
  ["Mount Everest", "Nepal", 27.99, 86.93], ["Mount Fuji", "Japan", 35.36, 138.73], ["Lake Baikal", "Russia", 53.5, 108.0, "asia"], ["Ha Long Bay", "Vietnam", 20.91, 107.18],
  ["Mount Bromo", "Indonesia", -7.94, 112.95], ["Mount Ararat", "Turkey", 39.7, 44.3], ["The fairy chimneys of Cappadocia", "Turkey", 38.64, 34.83],
  ["The stone pillars of Zhangjiajie", "China", 29.32, 110.43], ["Mount Kinabalu", "Malaysia", 6.08, 116.56], ["The Chocolate Hills", "Philippines", 9.83, 124.14],
  ["The Valley of Geysers in Kamchatka", "Russia", 54.43, 160.14, "asia"], ["Jeju Island", "South Korea", 33.38, 126.53], ["Wadi Rum", "Jordan", 29.58, 35.42],
  ["Sigiriya rock", "Sri Lanka", 7.96, 80.76], ["Phang Nga Bay", "Thailand", 8.27, 98.5], ["The Darvaza gas crater", "Turkmenistan", 40.25, 58.44],
  ["Mayon volcano", "Philippines", 13.26, 123.69], ["Annapurna", "Nepal", 28.6, 83.82], ["Huangshan, the Yellow Mountain", "China", 30.13, 118.17],
  // Europe
  ["Mont Blanc", "France", 45.83, 6.86], ["The Matterhorn", "Switzerland", 45.98, 7.66], ["Mount Etna", "Italy", 37.75, 14.99], ["Mount Vesuvius", "Italy", 40.82, 14.43],
  ["The Giant's Causeway", "United Kingdom", 55.24, -6.51], ["Loch Ness", "United Kingdom", 57.3, -4.45], ["The Cliffs of Moher", "Ireland", 52.97, -9.43],
  ["Geirangerfjord", "Norway", 62.1, 7.09], ["Plitvice Lakes", "Croatia", 44.88, 15.62], ["Mount Olympus", "Greece", 40.09, 22.36], ["Lake Como", "Italy", 46.0, 9.26],
  ["The Black Forest", "Germany", 48.0, 8.2], ["Geysir", "Iceland", 64.31, -20.3], ["Eyjafjallajökull", "Iceland", 63.63, -19.62], ["Mount Elbrus", "Russia", 43.35, 42.44],
  ["The White Cliffs of Dover", "United Kingdom", 51.13, 1.36], ["Ben Nevis", "United Kingdom", 56.8, -5.0], ["The North Cape", "Norway", 71.17, 25.78],
  ["Lake Bled", "Slovenia", 46.36, 14.09], ["The Dune of Pilat", "France", 44.59, -1.21],
  // North America
  ["The Grand Canyon", "United States of America", 36.1, -112.1], ["Niagara Falls", "Canada", 43.08, -79.07], ["Old Faithful geyser", "United States of America", 44.46, -110.83],
  ["Denali", "United States of America", 63.07, -151.0], ["Mount St. Helens", "United States of America", 46.2, -122.18], ["Death Valley", "United States of America", 36.5, -117.0],
  ["El Capitan in Yosemite", "United States of America", 37.73, -119.64], ["The Everglades", "United States of America", 25.5, -80.9],
  ["Kīlauea volcano", "United States of America", 19.41, -155.28], ["Monument Valley", "United States of America", 37.0, -110.1], ["Lake Louise", "Canada", 51.42, -116.18],
  ["The Hopewell Rocks on the Bay of Fundy", "Canada", 45.82, -64.58], ["Popocatépetl", "Mexico", 19.02, -98.62], ["Copper Canyon", "Mexico", 27.5, -107.8],
  ["Arenal volcano", "Costa Rica", 10.46, -84.7], ["Lake Nicaragua", "Nicaragua", 11.5, -85.5], ["The Great Salt Lake", "United States of America", 41.1, -112.5],
  ["The Blue Mountains of Jamaica", "Jamaica", 18.05, -76.58],
  // South America
  ["Iguazú Falls", "Argentina", -25.69, -54.44], ["Angel Falls", "Venezuela", 5.97, -62.54], ["Aconcagua", "Argentina", -32.65, -70.01],
  ["The Valley of the Moon in the Atacama", "Chile", -22.92, -68.29], ["The Uyuni salt flats", "Bolivia", -20.2, -67.5], ["Lake Titicaca", "Peru", -15.84, -69.9],
  ["Perito Moreno Glacier", "Argentina", -50.5, -73.05], ["Torres del Paine", "Chile", -50.94, -73.0], ["Sugarloaf Mountain", "Brazil", -22.95, -43.16],
  ["Cotopaxi", "Ecuador", -0.68, -78.44], ["The Pantanal wetlands", "Brazil", -17.7, -57.4], ["Kaieteur Falls", "Guyana", 5.18, -59.48], ["Mount Roraima", "Venezuela", 5.14, -60.76],
  ["Rainbow Mountain", "Peru", -13.87, -71.3], ["The dunes of Lençóis Maranhenses", "Brazil", -2.5, -43.1], ["Colca Canyon", "Peru", -15.6, -71.9],
  // Oceania
  ["Uluru", "Australia", -25.34, 131.04], ["The Daintree Rainforest", "Australia", -16.17, 145.42], ["The Twelve Apostles", "Australia", -38.66, 143.1],
  ["The Three Sisters in the Blue Mountains", "Australia", -33.73, 150.31], ["Kakadu", "Australia", -12.67, 132.83], ["Wave Rock", "Australia", -32.44, 118.9],
  ["The Bungle Bungle Range", "Australia", -17.5, 128.4], ["Cradle Mountain", "Australia", -41.68, 145.95], ["Bondi Beach", "Australia", -33.89, 151.27],
  ["Milford Sound", "New Zealand", -44.67, 167.93], ["Aoraki / Mount Cook", "New Zealand", -43.59, 170.14], ["Lake Taupō", "New Zealand", -38.8, 175.9],
  ["The geysers of Rotorua", "New Zealand", -38.16, 176.25], ["Mount Ngauruhoe", "New Zealand", -39.16, 175.63], ["Franz Josef Glacier", "New Zealand", -43.47, 170.19],
  ["Mount Wilhelm", "Papua New Guinea", -5.78, 145.03],
];

/** [name, what it is, the countries it belongs to] */
export type Thing = readonly [name: string, what: string, countries: readonly string[]];

export const FOOD: readonly Thing[] = [
  // Europe
  ["Pizza", "Flatbread baked with tomato and cheese", ["Italy"]], ["Parmesan", "Hard cheese", ["Italy"]], ["Tiramisu", "Coffee and mascarpone dessert", ["Italy"]],
  ["Paella", "Saffron rice cooked in a wide pan", ["Spain"]], ["Tapas", "Small plates to share", ["Spain"]], ["Baguette", "Long loaf of bread", ["France"]],
  ["Champagne", "Sparkling wine", ["France"]], ["Fish and chips", "Battered fish with fried potatoes", ["United Kingdom"]], ["Haggis", "Savoury pudding boiled in a casing", ["United Kingdom"]],
  ["Scotch whisky", "Spirit aged in oak casks", ["United Kingdom"]], ["Goulash", "Paprika beef stew", ["Hungary"]], ["Pierogi", "Filled dumplings", ["Poland"]],
  ["Feta", "Brined sheep's milk cheese", ["Greece"]], ["Fondue", "Melted cheese to dip bread in", ["Switzerland"]], ["Wiener schnitzel", "Breaded veal cutlet", ["Austria"]],
  ["Bratwurst", "Grilled sausage", ["Germany"]], ["Moules-frites", "Mussels with fries", ["Belgium"]], ["Smørrebrød", "Open sandwich on rye bread", ["Denmark"]],
  ["Köttbullar", "Small meatballs with lingonberry jam", ["Sweden"]], ["Guinness", "Dry stout", ["Ireland"]], ["Port", "Fortified wine", ["Portugal"]],
  ["Pastel de nata", "Custard tart", ["Portugal"]], ["Stroopwafel", "Two thin waffles with syrup between", ["Netherlands"]], ["Gouda", "Cheese sold in wheels", ["Netherlands"]],
  ["Pilsner", "Pale lager", ["Czechia"]], ["Halloumi", "Cheese that can be grilled", ["Cyprus"]],
  // Asia
  ["Sushi", "Vinegared rice with raw fish", ["Japan"]], ["Sake", "Rice wine", ["Japan"]], ["Tempura", "Seafood and vegetables in light batter", ["Japan"]],
  ["Kimchi", "Fermented cabbage with chilli", ["South Korea", "North Korea"]], ["Bulgogi", "Marinated grilled beef", ["South Korea"]], ["Phở", "Noodle soup with herbs", ["Vietnam"]],
  ["Bánh mì", "Filled baguette sandwich", ["Vietnam"]], ["Pad thai", "Stir-fried rice noodles", ["Thailand"]], ["Tom yum", "Hot and sour soup", ["Thailand"]],
  ["Peking duck", "Roast duck with thin pancakes", ["China"]], ["Dim sum", "Small steamed dishes served with tea", ["China"]], ["Masala dosa", "Crisp rice pancake with spiced potato", ["India"]],
  ["Tandoori chicken", "Chicken roasted in a clay oven", ["India"]], ["Nasi goreng", "Fried rice with sweet soy sauce", ["Indonesia"]], ["Rendang", "Slow-cooked spiced beef", ["Indonesia"]],
  ["Laksa", "Spicy coconut noodle soup", ["Malaysia", "Singapore"]], ["Adobo", "Meat braised in vinegar and soy sauce", ["Philippines"]], ["Döner kebab", "Meat cooked on a turning spit", ["Turkey"]],
  ["Turkish delight", "Sweet jelly cubes dusted with sugar", ["Turkey"]], ["Plov", "Rice cooked with meat and carrots", ["Uzbekistan"]], ["Ceylon tea", "Black tea", ["Sri Lanka"]],
  ["Khachapuri", "Cheese-filled bread", ["Georgia"]], ["Mansaf", "Lamb in fermented yoghurt with rice", ["Jordan"]], ["Kabsa", "Spiced rice with meat", ["Saudi Arabia"]],
  // Africa
  ["Jollof rice", "Rice cooked in tomato and pepper", ["Nigeria", "Ghana", "Senegal"]], ["Injera", "Sour spongy flatbread", ["Ethiopia", "Eritrea"]], ["Tagine", "Stew cooked in a cone-lidded pot", ["Morocco"]],
  ["Couscous", "Steamed semolina grains", ["Morocco", "Algeria", "Tunisia"]], ["Biltong", "Dried cured meat", ["South Africa"]], ["Bobotie", "Spiced mince baked with an egg topping", ["South Africa"]],
  ["Bunny chow", "Curry in a hollowed-out loaf", ["South Africa"]], ["Rooibos tea", "Red bush tea", ["South Africa"]], ["Koshari", "Rice, lentils and pasta with tomato sauce", ["Egypt"]],
  ["Ugali", "Stiff maize porridge", ["Kenya", "Tanzania"]], ["Nyama choma", "Roast goat or beef", ["Kenya"]], ["Fufu", "Pounded cassava and plantain dough", ["Ghana", "Nigeria"]],
  ["Thieboudienne", "Fish and rice", ["Senegal"]], ["Harissa", "Hot chilli paste", ["Tunisia"]], ["Piri-piri chicken", "Chicken grilled with hot chilli sauce", ["Mozambique"]],
  // North America
  ["Bourbon", "Whiskey made mostly from corn", ["United States of America"]], ["Clam chowder", "Creamy shellfish soup", ["United States of America"]], ["Gumbo", "Thick stew served over rice", ["United States of America"]],
  ["Buffalo wings", "Fried chicken wings in hot sauce", ["United States of America"]], ["Maple syrup", "Syrup boiled down from tree sap", ["Canada"]], ["Poutine", "Fries with cheese curds and gravy", ["Canada"]],
  ["Tacos", "Filled corn tortillas", ["Mexico"]], ["Guacamole", "Mashed avocado dip", ["Mexico"]], ["Tequila", "Spirit made from blue agave", ["Mexico"]],
  ["Mole", "Rich sauce of chillies and chocolate", ["Mexico"]], ["Jerk chicken", "Chicken grilled with a hot spice rub", ["Jamaica"]], ["Ackee and saltfish", "Fruit cooked with salted cod", ["Jamaica"]],
  ["Mojito", "Rum, lime and mint cocktail", ["Cuba"]], ["Ropa vieja", "Shredded stewed beef", ["Cuba"]], ["Pupusas", "Stuffed thick corn tortillas", ["El Salvador"]],
  ["Gallo pinto", "Rice and beans fried together", ["Costa Rica", "Nicaragua"]], ["Baleada", "Flour tortilla folded over beans", ["Honduras"]], ["Griot", "Fried marinated pork", ["Haiti"]],
  ["Mangú", "Mashed boiled plantains", ["Dominican Rep."]],
  // South America
  ["Ceviche", "Raw fish cured in citrus juice", ["Peru"]], ["Pisco sour", "Grape brandy cocktail with lime", ["Peru", "Chile"]], ["Asado", "Beef grilled slowly over coals", ["Argentina", "Uruguay"]],
  ["Chimichurri", "Parsley and garlic sauce for grilled meat", ["Argentina"]], ["Malbec", "Red wine", ["Argentina"]], ["Feijoada", "Black bean and pork stew", ["Brazil"]],
  ["Caipirinha", "Cachaça, lime and sugar cocktail", ["Brazil"]], ["Pão de queijo", "Small cheese bread rolls", ["Brazil"]], ["Arepas", "Grilled cornmeal cakes", ["Venezuela", "Colombia"]],
  ["Yerba mate", "Herbal tea sipped through a metal straw", ["Argentina", "Uruguay", "Paraguay", "Brazil"]], ["Bandeja paisa", "Platter of beans, rice, meat and egg", ["Colombia"]],
  ["Chivito", "Steak sandwich", ["Uruguay"]], ["Salteñas", "Baked pastries with a juicy filling", ["Bolivia"]], ["Pabellón criollo", "Shredded beef with rice, beans and plantain", ["Venezuela"]],
  ["Chipa", "Cheese and cassava bread", ["Paraguay"]], ["Cuy", "Roast guinea pig", ["Peru", "Ecuador"]],
  // Oceania
  ["Pavlova", "Meringue topped with cream and fruit", ["Australia", "New Zealand"]], ["Anzac biscuits", "Oat and coconut biscuits", ["Australia", "New Zealand"]],
  ["Flat white", "Espresso with steamed milk", ["Australia", "New Zealand"]], ["Lamington", "Sponge cake in chocolate and coconut", ["Australia"]], ["Vegemite", "Dark salty spread", ["Australia"]],
  ["Tim Tams", "Chocolate-coated biscuits", ["Australia"]], ["Fairy bread", "Buttered bread with sprinkles", ["Australia"]], ["Damper", "Bread baked in campfire coals", ["Australia"]],
  ["Hāngi", "Food steamed in an earth oven", ["New Zealand"]], ["Hokey pokey ice cream", "Vanilla ice cream with honeycomb toffee", ["New Zealand"]], ["Lolly cake", "Unbaked cake with sweets in it", ["New Zealand"]],
  ["Kava", "Drink made from a pepper plant's root", ["Fiji", "Vanuatu", "Tonga", "Samoa"]], ["Kokoda", "Raw fish in coconut milk and lime", ["Fiji"]], ["Mumu", "Feast cooked in an earth oven", ["Papua New Guinea"]],
];

export const ANIMALS: readonly Thing[] = [
  // Oceania
  ["Red kangaroo", "Marsupial", ["Australia"]], ["Koala", "Marsupial", ["Australia"]], ["Platypus", "Egg-laying mammal", ["Australia"]], ["Tasmanian devil", "Marsupial", ["Australia"]],
  ["Wombat", "Marsupial", ["Australia"]], ["Emu", "Flightless bird", ["Australia"]], ["Quokka", "Marsupial", ["Australia"]], ["Dingo", "Wild dog", ["Australia"]],
  ["Kiwi", "Flightless bird", ["New Zealand"]], ["Kākāpō", "Flightless parrot", ["New Zealand"]], ["Tuatara", "Reptile", ["New Zealand"]], ["Kea", "Mountain parrot", ["New Zealand"]],
  ["Southern cassowary", "Flightless bird", ["Australia", "Papua New Guinea", "Indonesia"]], ["Raggiana bird-of-paradise", "Bird", ["Papua New Guinea"]],
  // Asia
  ["Giant panda", "Bear", ["China"]], ["Golden snub-nosed monkey", "Monkey", ["China"]], ["Komodo dragon", "Lizard", ["Indonesia"]], ["Orangutan", "Great ape", ["Indonesia", "Malaysia"]],
  ["Bengal tiger", "Big cat", ["India", "Bangladesh", "Nepal", "Bhutan"]], ["Japanese macaque", "The snow monkey", ["Japan"]], ["Proboscis monkey", "Monkey", ["Malaysia", "Indonesia", "Brunei"]],
  ["Indian peafowl", "The peacock", ["India", "Sri Lanka", "Pakistan", "Nepal", "Bangladesh", "Bhutan"]], ["Wild Bactrian camel", "Two-humped camel", ["Mongolia", "China"]],
  ["Philippine tarsier", "Primate", ["Philippines"]], ["Przewalski's horse", "Wild horse", ["Mongolia"]], ["Saiga", "Antelope", ["Kazakhstan", "Mongolia", "Russia", "Uzbekistan"]],
  ["Arabian oryx", "Antelope", ["Oman", "Saudi Arabia", "United Arab Emirates", "Jordan", "Israel"]], ["Sloth bear", "Bear", ["India", "Sri Lanka", "Nepal"]],
  ["Red panda", "Tree-dwelling mammal", ["Nepal", "India", "Bhutan", "China", "Myanmar"]], ["Malayan tapir", "Hoofed mammal", ["Malaysia", "Thailand", "Indonesia", "Myanmar"]],
  ["Snow leopard", "Big cat", ["China", "Mongolia", "India", "Nepal", "Pakistan", "Afghanistan", "Kyrgyzstan", "Tajikistan", "Kazakhstan", "Russia", "Bhutan", "Uzbekistan"]],
  // Africa
  ["Ring-tailed lemur", "Primate", ["Madagascar"]], ["Fossa", "Cat-like carnivore", ["Madagascar"]], ["Aye-aye", "Primate", ["Madagascar"]],
  ["Mountain gorilla", "Great ape", ["Rwanda", "Uganda", "Dem. Rep. Congo"]], ["Okapi", "Relative of the giraffe", ["Dem. Rep. Congo"]], ["Bonobo", "Great ape", ["Dem. Rep. Congo"]],
  ["African penguin", "Penguin", ["South Africa", "Namibia"]], ["Meerkat", "Mongoose", ["South Africa", "Namibia", "Botswana", "Angola"]], ["Springbok", "Antelope", ["South Africa", "Namibia", "Botswana", "Angola"]],
  ["Ethiopian wolf", "Wild dog", ["Ethiopia"]], ["Gelada", "Monkey", ["Ethiopia"]], ["Mandrill", "Monkey", ["Gabon", "Cameroon", "Eq. Guinea", "Congo"]],
  ["Shoebill", "Wading bird", ["Uganda", "S. Sudan", "Zambia", "Tanzania", "Dem. Rep. Congo", "Rwanda"]], ["Barbary macaque", "Monkey", ["Morocco", "Algeria"]],
  ["Pygmy hippopotamus", "Small hippo", ["Liberia", "Sierra Leone", "Guinea", "Côte d'Ivoire"]],
  // Europe
  ["Iberian lynx", "Wild cat", ["Spain", "Portugal"]], ["European bison", "Wild cattle", ["Poland", "Belarus", "Lithuania", "Russia", "Ukraine", "Romania"]],
  ["Alpine ibex", "Wild goat", ["Italy", "Switzerland", "France", "Austria", "Germany", "Slovenia"]], ["Scottish wildcat", "Wild cat", ["United Kingdom"]],
  ["Saimaa ringed seal", "Freshwater seal", ["Finland"]], ["Olm", "Blind cave salamander", ["Slovenia", "Croatia", "Bosnia and Herz.", "Italy"]],
  ["Pyrenean desman", "Small aquatic mammal", ["Spain", "France", "Portugal", "Andorra"]], ["Svalbard reindeer", "Deer", ["Norway"]],
  ["Marsican brown bear", "Bear", ["Italy"]], ["Kri-kri", "Wild goat", ["Greece"]],
  // North America
  ["Bald eagle", "Bird of prey", ["United States of America", "Canada", "Mexico"]], ["American bison", "Wild cattle", ["United States of America", "Canada"]],
  ["Grizzly bear", "Bear", ["United States of America", "Canada"]], ["American alligator", "Reptile", ["United States of America"]], ["Axolotl", "Salamander", ["Mexico"]],
  ["Resplendent quetzal", "Bird", ["Mexico", "Guatemala", "Honduras", "El Salvador", "Nicaragua", "Costa Rica", "Panama"]], ["Gila monster", "Venomous lizard", ["United States of America", "Mexico"]],
  ["Greater roadrunner", "Bird", ["United States of America", "Mexico"]], ["Black-tailed prairie dog", "Burrowing rodent", ["United States of America", "Canada", "Mexico"]],
  ["Cuban crocodile", "Reptile", ["Cuba"]], ["Bee hummingbird", "The smallest bird", ["Cuba"]], ["California condor", "Vulture", ["United States of America", "Mexico"]],
  ["Pronghorn", "Hoofed mammal", ["United States of America", "Canada", "Mexico"]], ["Spirit bear", "White-coated black bear", ["Canada"]],
  // South America
  ["Vicuña", "Wild relative of the llama", ["Peru", "Bolivia", "Chile", "Argentina", "Ecuador"]], ["Guanaco", "Wild relative of the llama", ["Argentina", "Chile", "Peru", "Bolivia", "Paraguay"]],
  ["Capybara", "The largest rodent", ["Brazil", "Venezuela", "Colombia", "Argentina", "Paraguay", "Uruguay", "Peru", "Bolivia", "Ecuador", "Guyana", "Suriname"]],
  ["Andean condor", "Vulture", ["Argentina", "Chile", "Peru", "Bolivia", "Ecuador", "Colombia", "Venezuela"]], ["Galápagos giant tortoise", "Reptile", ["Ecuador"]],
  ["Marine iguana", "Lizard", ["Ecuador"]], ["Pink river dolphin", "Freshwater dolphin", ["Brazil", "Peru", "Colombia", "Bolivia", "Ecuador", "Venezuela"]],
  ["Golden lion tamarin", "Monkey", ["Brazil"]], ["Maned wolf", "Long-legged wild dog", ["Brazil", "Paraguay", "Argentina", "Bolivia", "Peru"]],
  ["Spectacled bear", "Bear", ["Venezuela", "Colombia", "Ecuador", "Peru", "Bolivia"]], ["Magellanic penguin", "Penguin", ["Argentina", "Chile"]],
  ["Darwin's rhea", "Flightless bird", ["Argentina", "Chile"]], ["Toco toucan", "Bird", ["Brazil", "Bolivia", "Paraguay", "Argentina", "Peru", "Guyana", "Suriname"]],
];
