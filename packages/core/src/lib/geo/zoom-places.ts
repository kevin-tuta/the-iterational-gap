import type { Spot } from "./places.js";

/**
 * More places inside the countries a game can zoom in on: the world lists (places.ts, categories.ts) have
 * a country's few most famous cities and sights, which is not enough for a whole game there. Keyed by the
 * zoom's id. A game zoomed in on a country also uses everything in the world lists that is in that country.
 * Written for this game, and in need of a review like the rest.
 */
export const ZOOM_PLACES: Record<string, { city: readonly Spot[]; building: readonly Spot[]; nature: readonly Spot[] }> = {
  us: {
    city: [
      ["Philadelphia", "United States of America", 39.95, -75.17], ["Phoenix", "United States of America", 33.45, -112.07], ["Dallas", "United States of America", 32.78, -96.8],
      ["San Diego", "United States of America", 32.72, -117.16], ["Detroit", "United States of America", 42.33, -83.05], ["Minneapolis", "United States of America", 44.98, -93.27],
      ["Nashville", "United States of America", 36.16, -86.78], ["Memphis", "United States of America", 35.15, -90.05], ["St. Louis", "United States of America", 38.63, -90.2],
      ["Portland, Oregon", "United States of America", 45.52, -122.68], ["Salt Lake City", "United States of America", 40.76, -111.89], ["Austin", "United States of America", 30.27, -97.74],
      ["San Antonio", "United States of America", 29.42, -98.49], ["Orlando", "United States of America", 28.54, -81.38], ["Pittsburgh", "United States of America", 40.44, -80.0],
      ["Cleveland", "United States of America", 41.5, -81.69], ["Kansas City", "United States of America", 39.1, -94.58], ["Charleston, South Carolina", "United States of America", 32.78, -79.93],
      ["Savannah", "United States of America", 32.08, -81.09], ["Albuquerque", "United States of America", 35.08, -106.65], ["Indianapolis", "United States of America", 39.77, -86.16],
      ["Baltimore", "United States of America", 39.29, -76.61], ["Milwaukee", "United States of America", 43.04, -87.91], ["Buffalo", "United States of America", 42.89, -78.88],
      ["Juneau", "United States of America", 58.3, -134.42], ["Boise", "United States of America", 43.62, -116.2], ["Omaha", "United States of America", 41.26, -95.93],
      ["Charlotte", "United States of America", 35.23, -80.84],
    ],
    building: [
      ["Disneyland", "United States of America", 33.81, -117.92], ["Walt Disney World", "United States of America", 28.39, -81.56], ["Graceland", "United States of America", 35.05, -90.02],
      ["The Alamo", "United States of America", 29.43, -98.49], ["Independence Hall", "United States of America", 39.95, -75.15], ["Fenway Park", "United States of America", 42.35, -71.1],
      ["The Pentagon", "United States of America", 38.87, -77.06], ["Area 51", "United States of America", 37.24, -115.81], ["Fort Knox", "United States of America", 37.89, -85.96],
      ["Wrigley Field", "United States of America", 41.95, -87.66], ["The Crazy Horse Memorial", "United States of America", 43.84, -103.62],
    ],
    nature: [
      ["Mount Rainier", "United States of America", 46.85, -121.76], ["Crater Lake", "United States of America", 42.94, -122.11], ["Zion Canyon", "United States of America", 37.3, -113.03],
      ["Arches National Park", "United States of America", 38.73, -109.59], ["The Great Smoky Mountains", "United States of America", 35.61, -83.49], ["Mammoth Cave", "United States of America", 37.19, -86.1],
      ["Lake Tahoe", "United States of America", 39.1, -120.03], ["Mount Washington", "United States of America", 44.27, -71.3], ["Devils Tower", "United States of America", 44.59, -104.72],
      ["The Badlands", "United States of America", 43.86, -102.34], ["Glacier National Park", "United States of America", 48.7, -113.72], ["Carlsbad Caverns", "United States of America", 32.15, -104.56],
      ["Big Sur", "United States of America", 36.27, -121.81], ["The Okefenokee Swamp", "United States of America", 30.74, -82.13], ["Mount Whitney", "United States of America", 36.58, -118.29],
      ["Bryce Canyon", "United States of America", 37.59, -112.19],
    ],
  },
  ca: {
    city: [
      ["Ottawa", "Canada", 45.42, -75.7], ["Quebec City", "Canada", 46.81, -71.21], ["Edmonton", "Canada", 53.55, -113.49], ["Winnipeg", "Canada", 49.9, -97.14],
      ["Halifax", "Canada", 44.65, -63.58], ["Victoria", "Canada", 48.43, -123.37], ["Saskatoon", "Canada", 52.13, -106.67], ["Regina", "Canada", 50.45, -104.62],
      ["St. John's", "Canada", 47.56, -52.71], ["Whitehorse", "Canada", 60.72, -135.06], ["Yellowknife", "Canada", 62.45, -114.37], ["Iqaluit", "Canada", 63.75, -68.52],
      ["Charlottetown", "Canada", 46.24, -63.13], ["Fredericton", "Canada", 45.96, -66.64], ["Thunder Bay", "Canada", 48.38, -89.25], ["Churchill", "Canada", 58.77, -94.17],
      ["Banff", "Canada", 51.18, -115.57], ["Whistler", "Canada", 50.12, -122.95], ["Dawson City", "Canada", 64.06, -139.43], ["Sudbury", "Canada", 46.49, -81.0],
      ["Kelowna", "Canada", 49.89, -119.5],
    ],
    building: [
      ["Parliament Hill", "Canada", 45.42, -75.7], ["West Edmonton Mall", "Canada", 53.52, -113.62], ["Green Gables", "Canada", 46.49, -63.38],
      ["The Viking site at L'Anse aux Meadows", "Canada", 51.6, -55.53], ["Capilano Suspension Bridge", "Canada", 49.34, -123.11], ["The Fortress of Louisbourg", "Canada", 45.89, -59.99],
      ["The Calgary Stampede grounds", "Canada", 51.04, -114.05], ["Confederation Bridge", "Canada", 46.21, -63.75], ["Signal Hill", "Canada", 47.57, -52.68],
    ],
    nature: [
      ["Moraine Lake", "Canada", 51.32, -116.19], ["The Athabasca Glacier", "Canada", 52.19, -117.26], ["Mount Logan", "Canada", 60.57, -140.4], ["Great Bear Lake", "Canada", 66.0, -121.0],
      ["Great Slave Lake", "Canada", 61.7, -114.0], ["Peggy's Cove", "Canada", 44.49, -63.92], ["Gros Morne", "Canada", 49.6, -57.8], ["The Cape Breton Highlands", "Canada", 46.74, -60.65],
      ["Lake Winnipeg", "Canada", 52.1, -97.3], ["Virginia Falls on the Nahanni", "Canada", 61.61, -125.74], ["Algonquin Park", "Canada", 45.84, -78.38], ["Percé Rock", "Canada", 48.52, -64.2],
      ["Mount Thor on Baffin Island", "Canada", 66.53, -65.32], ["Long Beach at Tofino", "Canada", 49.07, -125.76], ["Haida Gwaii", "Canada", 53.25, -132.07],
    ],
  },
  au: {
    city: [
      ["Gold Coast", "Australia", -28.02, 153.4], ["Cairns", "Australia", -16.92, 145.77], ["Newcastle", "Australia", -32.93, 151.78], ["Townsville", "Australia", -19.26, 146.82],
      ["Broome", "Australia", -17.96, 122.24], ["Kalgoorlie", "Australia", -30.75, 121.47], ["Launceston", "Australia", -41.44, 147.14], ["Byron Bay", "Australia", -28.64, 153.61],
      ["Geelong", "Australia", -38.15, 144.36], ["Wollongong", "Australia", -34.42, 150.89], ["Coober Pedy", "Australia", -29.01, 134.75], ["Mount Isa", "Australia", -20.73, 139.49],
      ["Fremantle", "Australia", -32.06, 115.74], ["Ballarat", "Australia", -37.56, 143.85], ["Port Douglas", "Australia", -16.48, 145.46], ["Broken Hill", "Australia", -31.95, 141.45],
      ["Exmouth", "Australia", -21.93, 114.13], ["Katherine", "Australia", -14.46, 132.26],
    ],
    building: [
      ["The Port Arthur convict site", "Australia", -43.15, 147.85], ["The Big Banana", "Australia", -30.27, 153.13], ["The Parkes radio telescope", "Australia", -33.0, 148.26],
      ["The Australian War Memorial", "Australia", -35.28, 149.15], ["Flinders Street Station", "Australia", -37.82, 144.97], ["The Gabba", "Australia", -27.49, 153.04],
      ["The penguin parade on Phillip Island", "Australia", -38.51, 145.15], ["The Museum of Old and New Art", "Australia", -42.81, 147.26],
    ],
    nature: [
      ["Kings Canyon", "Australia", -24.25, 131.57], ["Kata Tjuta", "Australia", -25.3, 130.73], ["Coral Bay on Ningaloo Reef", "Australia", -23.14, 113.77], ["The Pinnacles", "Australia", -30.6, 115.16],
      ["Monkey Mia in Shark Bay", "Australia", -25.79, 113.72], ["Lake Eyre", "Australia", -28.4, 137.3], ["Mount Kosciuszko", "Australia", -36.46, 148.26], ["Wilsons Promontory", "Australia", -39.0, 146.4],
      ["Wineglass Bay", "Australia", -42.15, 148.3], ["Kangaroo Island", "Australia", -35.8, 137.2], ["K'gari (Fraser Island)", "Australia", -25.25, 153.17], ["Whitehaven Beach", "Australia", -20.28, 149.04],
      ["Karijini", "Australia", -22.5, 118.3], ["Horizontal Falls", "Australia", -16.38, 123.96], ["Cape York", "Australia", -10.69, 142.53], ["The Nullarbor Plain", "Australia", -31.0, 129.0],
      ["The Great Ocean Road at Lorne", "Australia", -38.54, 143.98],
    ],
  },
  cn: {
    city: [
      ["Guangzhou", "China", 23.13, 113.26], ["Shenzhen", "China", 22.54, 114.06], ["Chengdu", "China", 30.57, 104.07], ["Chongqing", "China", 29.56, 106.55], ["Xi'an", "China", 34.34, 108.94],
      ["Wuhan", "China", 30.59, 114.31], ["Nanjing", "China", 32.06, 118.8], ["Hangzhou", "China", 30.27, 120.16], ["Tianjin", "China", 39.13, 117.2], ["Harbin", "China", 45.8, 126.53],
      ["Lhasa", "China", 29.65, 91.14], ["Ürümqi", "China", 43.83, 87.62], ["Kunming", "China", 25.04, 102.71], ["Guilin", "China", 25.27, 110.29], ["Suzhou", "China", 31.3, 120.58],
      ["Qingdao", "China", 36.07, 120.38], ["Shenyang", "China", 41.8, 123.43], ["Kashgar", "China", 39.47, 75.99], ["Lanzhou", "China", 36.06, 103.83], ["Xiamen", "China", 24.48, 118.09],
      ["Dalian", "China", 38.91, 121.61], ["Sanya", "China", 18.25, 109.51], ["Hohhot", "China", 40.84, 111.75], ["Changsha", "China", 28.23, 112.94], ["Dunhuang", "China", 40.14, 94.66],
      ["Lijiang", "China", 26.87, 100.23], ["Pingyao", "China", 37.2, 112.18],
    ],
    building: [
      ["The Three Gorges Dam", "China", 30.82, 111.0], ["The Temple of Heaven", "China", 39.88, 116.41], ["The Summer Palace", "China", 40.0, 116.27], ["The Leshan Giant Buddha", "China", 29.54, 103.77],
      ["The Shaolin Temple", "China", 34.51, 112.94], ["The Mogao Caves", "China", 40.04, 94.8], ["The Chengdu panda base", "China", 30.73, 104.15], ["The Longmen Grottoes", "China", 34.56, 112.47],
      ["The fort at Jiayuguan", "China", 39.8, 98.22], ["The Hanging Temple", "China", 39.66, 113.71],
    ],
    nature: [
      ["The Li River at Yangshuo", "China", 24.78, 110.49], ["Jiuzhaigou", "China", 33.26, 103.92], ["Tiger Leaping Gorge", "China", 27.19, 100.11], ["Mount Tai", "China", 36.25, 117.1],
      ["Qinghai Lake", "China", 36.9, 100.2], ["The Stone Forest", "China", 24.82, 103.33], ["The rainbow mountains of Zhangye", "China", 38.92, 100.13], ["Hukou Falls on the Yellow River", "China", 36.15, 110.44],
      ["Mount Emei", "China", 29.52, 103.33], ["The Taklamakan Desert", "China", 39.0, 83.0], ["The Turpan Depression", "China", 42.6, 89.3], ["Everest's north base camp", "China", 28.14, 86.85],
      ["Namtso Lake", "China", 30.7, 90.6], ["The Heavenly Lake of Tianshan", "China", 43.88, 88.13],
    ],
  },
  ru: {
    city: [
      ["Kazan", "Russia", 55.8, 49.11], ["Yekaterinburg", "Russia", 56.84, 60.6], ["Nizhny Novgorod", "Russia", 56.33, 44.0], ["Sochi", "Russia", 43.6, 39.73], ["Volgograd", "Russia", 48.71, 44.51],
      ["Kaliningrad", "Russia", 54.71, 20.51], ["Murmansk", "Russia", 68.97, 33.07], ["Irkutsk", "Russia", 52.29, 104.3], ["Yakutsk", "Russia", 62.03, 129.73], ["Omsk", "Russia", 54.99, 73.37],
      ["Samara", "Russia", 53.2, 50.15], ["Rostov-on-Don", "Russia", 47.24, 39.71], ["Krasnoyarsk", "Russia", 56.01, 92.87], ["Khabarovsk", "Russia", 48.48, 135.08], ["Arkhangelsk", "Russia", 64.54, 40.54],
      ["Norilsk", "Russia", 69.35, 88.2], ["Magadan", "Russia", 59.56, 150.8], ["Petropavlovsk-Kamchatsky", "Russia", 53.02, 158.65], ["Chelyabinsk", "Russia", 55.16, 61.4], ["Ufa", "Russia", 54.74, 55.97],
      ["Perm", "Russia", 58.01, 56.25], ["Grozny", "Russia", 43.32, 45.69], ["Veliky Novgorod", "Russia", 58.52, 31.27], ["Suzdal", "Russia", 56.42, 40.45], ["Yuzhno-Sakhalinsk", "Russia", 46.96, 142.73],
      ["Tomsk", "Russia", 56.49, 84.95], ["Vorkuta", "Russia", 67.5, 64.04], ["Oymyakon", "Russia", 63.46, 142.79],
    ],
    building: [
      ["The wooden churches of Kizhi", "Russia", 62.07, 35.22], ["Peterhof Palace", "Russia", 59.88, 29.91], ["The Motherland Calls statue", "Russia", 48.74, 44.54], ["Star City", "Russia", 55.88, 38.11],
      ["The Vostochny Cosmodrome", "Russia", 51.88, 128.33], ["The Trinity Lavra of St. Sergius", "Russia", 56.31, 38.13], ["The Solovetsky Monastery", "Russia", 65.02, 35.71],
    ],
    nature: [
      ["Lake Ladoga", "Russia", 60.8, 31.5], ["Klyuchevskaya Sopka volcano", "Russia", 56.06, 160.64], ["The Lena Pillars", "Russia", 61.1, 127.35], ["The Putorana Plateau", "Russia", 69.0, 94.0],
      ["The Curonian Spit", "Russia", 55.15, 20.85], ["Mount Belukha", "Russia", 49.81, 86.59], ["Lake Onega", "Russia", 61.7, 35.5], ["The Volga Delta", "Russia", 46.0, 48.5],
      ["Mount Narodnaya in the Urals", "Russia", 65.03, 60.12], ["The Manpupuner rock pillars", "Russia", 62.26, 59.3], ["The Stolby rock pillars", "Russia", 55.92, 92.73],
    ],
  },
};
