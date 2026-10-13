import { type CountryShape, type MapContinent, type Topology, decodeCountries } from "@dtg/protocol";
import { ATLAS_50M } from "./atlas.js";
import { regionShapeOf } from "./regions.js";

/**
 * The countries Pinpoint knows. `atlas` is the name the outline data uses, `name` the one players see.
 * A country in two continents lists both, its main one first. `minor` marks the very small states and
 * island nations, which are asked for less often. `place` marks territories that are never asked for as
 * a country but that cities and buildings can be in.
 *
 * The countries asked for are the United Nations' member states (bar Tuvalu, too small for the outlines).
 */
export interface Country {
  atlas: string;
  name: string;
  continents: readonly MapContinent[];
  minor: boolean;
  place: boolean;
}

type Row = string | [atlas: string, name: string];
const rows = (continents: MapContinent[], list: Row[], flags: { minor?: boolean; place?: boolean } = {}): Country[] =>
  list.map((r) => ({ atlas: typeof r === "string" ? r : r[0], name: typeof r === "string" ? r : r[1], continents, minor: flags.minor ?? false, place: flags.place ?? false }));

export const COUNTRIES: readonly Country[] = [
  ...rows(["africa"], [
    "Algeria", "Angola", "Benin", "Botswana", "Burkina Faso", "Burundi", "Cameroon", ["Central African Rep.", "Central African Republic"], "Chad",
    ["Congo", "Republic of the Congo"], ["Dem. Rep. Congo", "Democratic Republic of the Congo"], "Côte d'Ivoire", "Djibouti", "Egypt",
    ["Eq. Guinea", "Equatorial Guinea"], "Eritrea", ["eSwatini", "Eswatini"], "Ethiopia", "Gabon", ["Gambia", "The Gambia"], "Ghana", "Guinea", "Guinea-Bissau",
    "Kenya", "Lesotho", "Liberia", "Libya", "Madagascar", "Malawi", "Mali", "Mauritania", "Morocco", "Mozambique", "Namibia", "Niger", "Nigeria", "Rwanda",
    "Senegal", "Sierra Leone", "Somalia", "South Africa", ["S. Sudan", "South Sudan"], "Sudan", "Tanzania", "Togo", "Tunisia", "Uganda", "Zambia", "Zimbabwe",
  ]),
  ...rows(["africa"], ["Cabo Verde", "Comoros", "Mauritius", ["São Tomé and Principe", "São Tomé and Príncipe"], "Seychelles"], { minor: true }),
  ...rows(["asia"], [
    "Afghanistan", "Armenia", "Azerbaijan", "Bangladesh", "Bhutan", "Cambodia", "China", "Georgia", "India", "Indonesia", "Iran", "Iraq", "Israel", "Japan",
    "Jordan", "Kazakhstan", "Kuwait", "Kyrgyzstan", "Laos", "Lebanon", "Malaysia", "Mongolia", "Myanmar", "Nepal", "North Korea", "Oman", "Pakistan",
    "Philippines", "Qatar", "Saudi Arabia", "South Korea", "Sri Lanka", "Syria", "Tajikistan", "Thailand", "Timor-Leste", "Turkmenistan",
    "United Arab Emirates", "Uzbekistan", "Vietnam", "Yemen",
  ]),
  ...rows(["asia", "europe"], ["Turkey"]),
  ...rows(["asia"], ["Bahrain", "Brunei", "Maldives", "Singapore"], { minor: true }),
  ...rows(["asia"], ["Hong Kong", "Taiwan"], { place: true }),
  ...rows(["europe"], [
    "Albania", "Austria", "Belarus", "Belgium", ["Bosnia and Herz.", "Bosnia and Herzegovina"], "Bulgaria", "Croatia", "Cyprus", "Czechia", "Denmark", "Estonia",
    "Finland", "France", "Germany", "Greece", "Hungary", "Iceland", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Moldova", "Montenegro",
    "Netherlands", ["Macedonia", "North Macedonia"], "Norway", "Poland", "Portugal", "Romania", "Serbia", "Slovakia", "Slovenia", "Spain", "Sweden",
    "Switzerland", "Ukraine", "United Kingdom",
  ]),
  ...rows(["europe", "asia"], ["Russia"]),
  ...rows(["europe"], ["Andorra", "Liechtenstein", "Malta", "Monaco", "San Marino"], { minor: true }),
  ...rows(["europe"], [["Vatican", "Vatican City"]], { place: true }),
  ...rows(["northAmerica"], [
    "Bahamas", "Belize", "Canada", "Costa Rica", "Cuba", ["Dominican Rep.", "Dominican Republic"], "El Salvador", "Guatemala", "Haiti", "Honduras", "Jamaica",
    "Mexico", "Nicaragua", "Panama", "Trinidad and Tobago", ["United States of America", "United States"],
  ]),
  ...rows(
    ["northAmerica"],
    [["Antigua and Barb.", "Antigua and Barbuda"], "Barbados", "Dominica", "Grenada", ["St. Kitts and Nevis", "Saint Kitts and Nevis"], "Saint Lucia", ["St. Vin. and Gren.", "Saint Vincent and the Grenadines"]],
    { minor: true },
  ),
  ...rows(["southAmerica"], ["Argentina", "Bolivia", "Brazil", "Chile", "Colombia", "Ecuador", "Guyana", "Paraguay", "Peru", "Suriname", "Uruguay", "Venezuela"]),
  ...rows(["oceania"], ["Australia", "Fiji", "New Zealand", "Papua New Guinea", ["Solomon Is.", "Solomon Islands"]]),
  ...rows(["oceania"], ["Kiribati", ["Marshall Is.", "Marshall Islands"], "Micronesia", "Nauru", "Palau", "Samoa", "Tonga", "Vanuatu"], { minor: true }),
];

const byAtlas = new Map(COUNTRIES.map((c) => [c.atlas, c]));
export const countryOf = (atlas: string): Country | undefined => byAtlas.get(atlas);

let shapes: Map<string, CountryShape> | null = null;

/** A country's outline (or a state's or province's), by its name in the outline data. The outlines are read the first time one is asked for. */
export function shapeOf(atlas: string): CountryShape | undefined {
  // A state or province ("us:Texas") is in the regions' own outlines.
  if (atlas.includes(":")) return regionShapeOf(atlas);
  shapes ??= new Map(decodeCountries(JSON.parse(ATLAS_50M) as Topology).map((s) => [s.name, s]));
  return shapes.get(atlas);
}
