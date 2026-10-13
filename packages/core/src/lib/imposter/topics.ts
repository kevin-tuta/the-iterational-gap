/**
 * Topic cards for Imposter's word-grid mode: sixteen words on one subject. Everyone sees the whole grid;
 * the secret word is one of them. Written for this game.
 */
export interface ImposterTopic {
  topic: string;
  words: readonly string[];
}

const t = (topic: string, words: string): ImposterTopic => ({ topic, words: words.split(", ") });

export const IMPOSTER_TOPICS: readonly ImposterTopic[] = [
  t("Zoo animals", "Lion, Giraffe, Penguin, Elephant, Zebra, Gorilla, Flamingo, Crocodile, Kangaroo, Rhino, Otter, Camel, Tiger, Meerkat, Hippo, Parrot"),
  t("Fruit", "Apple, Banana, Mango, Cherry, Pineapple, Grape, Lemon, Peach, Kiwi, Watermelon, Pear, Strawberry, Coconut, Plum, Orange, Fig"),
  t("Sports", "Football, Tennis, Golf, Boxing, Rugby, Cricket, Swimming, Hockey, Basketball, Skiing, Rowing, Fencing, Cycling, Archery, Surfing, Judo"),
  t("Jobs", "Doctor, Plumber, Chef, Pilot, Teacher, Farmer, Dentist, Firefighter, Lawyer, Baker, Nurse, Builder, Vet, Librarian, Electrician, Postman"),
  t("In the kitchen", "Kettle, Toaster, Whisk, Fridge, Oven, Colander, Spatula, Blender, Saucepan, Sink, Grater, Ladle, Microwave, Corkscrew, Teapot, Apron"),
  t("Countries", "France, Japan, Brazil, Egypt, Canada, India, Mexico, Norway, Kenya, Greece, Australia, Peru, Italy, Iceland, Thailand, Morocco"),
  t("Musical instruments", "Piano, Violin, Trumpet, Drums, Flute, Guitar, Harp, Saxophone, Cello, Banjo, Accordion, Clarinet, Tuba, Bagpipes, Xylophone, Harmonica"),
  t("Weather", "Rain, Snow, Fog, Thunder, Hail, Rainbow, Tornado, Frost, Heatwave, Drizzle, Blizzard, Lightning, Breeze, Hurricane, Sleet, Mist"),
  t("Vehicles", "Bus, Tractor, Submarine, Helicopter, Bicycle, Tram, Ferry, Motorbike, Ambulance, Scooter, Canoe, Rocket, Taxi, Lorry, Caravan, Sledge"),
  t("Clothes", "Scarf, Jeans, Raincoat, Slippers, Waistcoat, Gloves, Pyjamas, Tie, Hoodie, Sandals, Dungarees, Bow tie, Wellies, Cardigan, Shorts, Beret"),
  t("At the beach", "Sandcastle, Seagull, Deckchair, Lighthouse, Crab, Surfboard, Seaweed, Bucket, Sunscreen, Pier, Jellyfish, Shell, Lifeguard, Ice cream, Towel, Wave"),
  t("Breakfast", "Toast, Porridge, Pancakes, Bacon, Cereal, Croissant, Omelette, Yoghurt, Waffles, Marmalade, Muesli, Sausage, Bagel, Crumpet, Coffee, Orange juice"),
  t("School", "Blackboard, Homework, Ruler, Assembly, Playground, Detention, Register, Rucksack, Canteen, Exam, Headteacher, Locker, Textbook, Uniform, Bell, Report"),
  t("Fairy tales", "Dragon, Wolf, Giant, Witch, Castle, Beanstalk, Mirror, Slipper, Spindle, Troll, Gingerbread, Frog, Goose, Cottage, Wand, Tower"),
  t("In space", "Moon, Comet, Astronaut, Satellite, Black hole, Mars, Rocket, Saturn, Meteor, Galaxy, Telescope, Sun, Alien, Orbit, Eclipse, Space station"),
  t("Hobbies", "Knitting, Fishing, Chess, Gardening, Painting, Baking, Birdwatching, Pottery, Juggling, Hiking, Origami, Photography, Camping, Karaoke, Jigsaws, Yoga"),
  t("Desserts", "Trifle, Brownie, Cheesecake, Custard, Meringue, Sorbet, Doughnut, Jelly, Crumble, Eclair, Fudge, Tiramisu, Flapjack, Sundae, Mousse, Shortbread"),
  t("Insects and bugs", "Ant, Wasp, Ladybird, Moth, Beetle, Grasshopper, Dragonfly, Spider, Flea, Butterfly, Earwig, Mosquito, Caterpillar, Woodlouse, Bee, Cricket"),
  t("Tools", "Hammer, Spanner, Saw, Drill, Chisel, Pliers, Screwdriver, Ladder, Wheelbarrow, Spade, Tape measure, Paintbrush, Axe, Trowel, Spirit level, Rake"),
  t("At the fairground", "Carousel, Dodgems, Candyfloss, Helter-skelter, Ferris wheel, Coconut shy, Ghost train, Waltzer, Hook-a-duck, Toffee apple, Rollercoaster, Fortune teller, Big dipper, Hall of mirrors, Popcorn, Goldfish"),
  t("Things with wheels", "Pram, Skateboard, Trolley, Wheelchair, Unicycle, Suitcase, Roller skates, Go-kart, Lawnmower, Office chair, Tricycle, Wheelie bin, Rickshaw, Steam engine, Pushchair, Golf buggy"),
  t("Pizza toppings", "Mushroom, Pepperoni, Pineapple, Olive, Anchovy, Sweetcorn, Ham, Onion, Spinach, Chicken, Tuna, Pepper, Mozzarella, Basil, Chilli, Egg"),
  t("Board and card games", "Chess, Snap, Draughts, Poker, Dominoes, Bingo, Snakes and ladders, Backgammon, Noughts and crosses, Bridge, Charades, Hangman, Ludo, Solitaire, Darts, Marbles"),
  t("In the garden", "Shed, Hosepipe, Compost, Greenhouse, Hedge, Gnome, Pond, Wheelbarrow, Bird table, Trellis, Lawn, Scarecrow, Patio, Rhubarb, Hammock, Slug"),
  t("Sea creatures", "Octopus, Dolphin, Shark, Seahorse, Lobster, Whale, Starfish, Eel, Turtle, Squid, Walrus, Stingray, Clam, Seal, Swordfish, Coral"),
  t("Film genres", "Western, Horror, Musical, Comedy, Thriller, Romance, Cartoon, Documentary, Fantasy, War film, Heist, Disaster, Spy film, Silent film, Sci-fi, Whodunnit"),
  t("Around the house", "Sofa, Doormat, Staircase, Chimney, Radiator, Wardrobe, Letterbox, Loft, Curtains, Bookshelf, Fireplace, Bathtub, Cellar, Doorbell, Mantelpiece, Skirting board"),
  t("Shops", "Bakery, Butcher, Florist, Chemist, Bookshop, Greengrocer, Toyshop, Fishmonger, Newsagent, Jeweller, Barber, Launderette, Hardware shop, Sweet shop, Pet shop, Tailor"),
  t("Mythical creatures", "Unicorn, Mermaid, Phoenix, Centaur, Griffin, Werewolf, Vampire, Yeti, Kraken, Goblin, Pegasus, Cyclops, Fairy, Minotaur, Leprechaun, Sphinx"),
  t("Drinks", "Lemonade, Milkshake, Cocoa, Tea, Smoothie, Cola, Ginger beer, Espresso, Squash, Tonic water, Cider, Coconut water, Iced tea, Tomato juice, Milk, Sparkling water"),
  t("On a farm", "Tractor, Barn, Haystack, Sheepdog, Scarecrow, Cockerel, Pigsty, Combine harvester, Orchard, Trough, Stable, Milking parlour, Goat, Silo, Duck pond, Fence"),
  t("Things that fly", "Kite, Bat, Balloon, Glider, Drone, Owl, Frisbee, Paper plane, Zeppelin, Hummingbird, Parachute, Boomerang, Arrow, Bumblebee, Jet, Confetti"),
  t("At the circus", "Clown, Trapeze, Juggler, Ringmaster, Tightrope, Acrobat, Big top, Strongman, Cannon, Unicycle, Stilts, Fire-eater, Magician, Lion tamer, Sawdust, Custard pie"),
  t("Camping", "Tent, Sleeping bag, Campfire, Torch, Marshmallow, Compass, Rucksack, Mosquito, Flask, Guy rope, Penknife, Map, Midge, Stove, Wellies, Groundsheet"),
  t("Body parts", "Elbow, Knee, Eyebrow, Thumb, Ankle, Chin, Shoulder, Earlobe, Heel, Wrist, Nostril, Knuckle, Tongue, Spine, Eyelash, Shin"),
  t("Pirates", "Parrot, Treasure, Plank, Eyepatch, Cutlass, Galleon, Anchor, Hook, Map, Cannon, Rum, Skull, Crow's nest, Mutiny, Doubloon, Peg leg"),
  t("In a hospital", "Stethoscope, Bandage, Ambulance, Stretcher, Plaster cast, Thermometer, Surgeon, Ward, X-ray, Crutches, Syringe, Waiting room, Midwife, Wheelchair, Scalpel, Drip"),
  t("Winter", "Snowman, Icicle, Mittens, Sledge, Hot chocolate, Fireplace, Scarf, Robin, Blizzard, Igloo, Skates, Frostbite, Snowball, Hibernation, Thermals, Grit"),
  t("At a wedding", "Bouquet, Confetti, Ring, Veil, Best man, Cake, Speech, Bridesmaid, Vows, First dance, Marquee, Buttonhole, Toast, Photographer, Honeymoon, Aisle"),
  t("Castles and knights", "Moat, Drawbridge, Dungeon, Armour, Jousting, Sword, Throne, Catapult, Shield, Jester, Banquet, Portcullis, Squire, Turret, Siege, Crown"),
];
