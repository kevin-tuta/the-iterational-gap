/**
 * The flags Pinpoint shows: each country's name in the outline data, and its two-letter code, which is the
 * name of its picture (the client serves them at `/map/flags/<code>.svg`, from the flag-icons package).
 *
 * Left out on purpose: Afghanistan and Syria, where which flag is the country's is disputed or has just
 * changed, so the game doesn't rule on it.
 */
export const FLAG_CODES: Readonly<Record<string, string>> = {
  // Africa
  Algeria: "dz", Angola: "ao", Benin: "bj", Botswana: "bw", "Burkina Faso": "bf", Burundi: "bi", Cameroon: "cm", "Central African Rep.": "cf", Chad: "td",
  Congo: "cg", "Dem. Rep. Congo": "cd", "Côte d'Ivoire": "ci", Djibouti: "dj", Egypt: "eg", "Eq. Guinea": "gq", Eritrea: "er", eSwatini: "sz", Ethiopia: "et",
  Gabon: "ga", Gambia: "gm", Ghana: "gh", Guinea: "gn", "Guinea-Bissau": "gw", Kenya: "ke", Lesotho: "ls", Liberia: "lr", Libya: "ly", Madagascar: "mg",
  Malawi: "mw", Mali: "ml", Mauritania: "mr", Morocco: "ma", Mozambique: "mz", Namibia: "na", Niger: "ne", Nigeria: "ng", Rwanda: "rw", Senegal: "sn",
  "Sierra Leone": "sl", Somalia: "so", "South Africa": "za", "S. Sudan": "ss", Sudan: "sd", Tanzania: "tz", Togo: "tg", Tunisia: "tn", Uganda: "ug",
  Zambia: "zm", Zimbabwe: "zw", "Cabo Verde": "cv", Comoros: "km", Mauritius: "mu", "São Tomé and Principe": "st", Seychelles: "sc",
  // Asia
  Armenia: "am", Azerbaijan: "az", Bangladesh: "bd", Bhutan: "bt", Cambodia: "kh", China: "cn", Georgia: "ge", India: "in", Indonesia: "id", Iran: "ir",
  Iraq: "iq", Israel: "il", Japan: "jp", Jordan: "jo", Kazakhstan: "kz", Kuwait: "kw", Kyrgyzstan: "kg", Laos: "la", Lebanon: "lb", Malaysia: "my",
  Mongolia: "mn", Myanmar: "mm", Nepal: "np", "North Korea": "kp", Oman: "om", Pakistan: "pk", Philippines: "ph", Qatar: "qa", "Saudi Arabia": "sa",
  "South Korea": "kr", "Sri Lanka": "lk", Tajikistan: "tj", Thailand: "th", "Timor-Leste": "tl", Turkmenistan: "tm", "United Arab Emirates": "ae",
  Uzbekistan: "uz", Vietnam: "vn", Yemen: "ye", Turkey: "tr", Bahrain: "bh", Brunei: "bn", Maldives: "mv", Singapore: "sg",
  // Europe
  Albania: "al", Austria: "at", Belarus: "by", Belgium: "be", "Bosnia and Herz.": "ba", Bulgaria: "bg", Croatia: "hr", Cyprus: "cy", Czechia: "cz",
  Denmark: "dk", Estonia: "ee", Finland: "fi", France: "fr", Germany: "de", Greece: "gr", Hungary: "hu", Iceland: "is", Ireland: "ie", Italy: "it",
  Latvia: "lv", Lithuania: "lt", Luxembourg: "lu", Moldova: "md", Montenegro: "me", Netherlands: "nl", Macedonia: "mk", Norway: "no", Poland: "pl",
  Portugal: "pt", Romania: "ro", Serbia: "rs", Slovakia: "sk", Slovenia: "si", Spain: "es", Sweden: "se", Switzerland: "ch", Ukraine: "ua",
  "United Kingdom": "gb", Russia: "ru", Andorra: "ad", Liechtenstein: "li", Malta: "mt", Monaco: "mc", "San Marino": "sm",
  // North America
  Bahamas: "bs", Belize: "bz", Canada: "ca", "Costa Rica": "cr", Cuba: "cu", "Dominican Rep.": "do", "El Salvador": "sv", Guatemala: "gt", Haiti: "ht",
  Honduras: "hn", Jamaica: "jm", Mexico: "mx", Nicaragua: "ni", Panama: "pa", "Trinidad and Tobago": "tt", "United States of America": "us",
  "Antigua and Barb.": "ag", Barbados: "bb", Dominica: "dm", Grenada: "gd", "St. Kitts and Nevis": "kn", "Saint Lucia": "lc", "St. Vin. and Gren.": "vc",
  // South America
  Argentina: "ar", Bolivia: "bo", Brazil: "br", Chile: "cl", Colombia: "co", Ecuador: "ec", Guyana: "gy", Paraguay: "py", Peru: "pe", Suriname: "sr",
  Uruguay: "uy", Venezuela: "ve",
  // Oceania
  Australia: "au", Fiji: "fj", "New Zealand": "nz", "Papua New Guinea": "pg", "Solomon Is.": "sb", Kiribati: "ki", "Marshall Is.": "mh", Micronesia: "fm",
  Nauru: "nr", Palau: "pw", Samoa: "ws", Tonga: "to", Vanuatu: "vu",
};

/**
 * Flags that can't be told apart at a glance. Each pair is asked as one question, shown with the first
 * country's flag, and a pin in either country counts.
 */
export const FLAG_TWINS: readonly (readonly [string, string])[] = [
  ["Chad", "Romania"],
  ["Indonesia", "Monaco"],
];

/** Where the client serves a flag's picture. */
export const flagPath = (code: string): string => `/map/flags/${code}.svg`;
