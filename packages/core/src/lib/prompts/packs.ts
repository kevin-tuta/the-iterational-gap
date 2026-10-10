import type { Settings } from "@dtg/protocol";
import { type Rng, shuffle } from "../../shared/rng.js";

/** Curated prompt packs. All family-safe. */
export const PACKS: Record<Settings["pack"], readonly string[]> = {
  classic: [
    "A cat riding a skateboard", "A haunted vending machine", "The moon eating a sandwich", "A dragon at the dentist",
    "Grandma winning a breakdance battle", "A snowman on a beach holiday", "A robot walking a dog", "Pirates on a roller coaster",
    "A volcano made of ice cream", "A ghost doing laundry", "A wizard stuck in traffic", "A cow in outer space",
    "A knight afraid of mice", "Aliens at a car wash", "A banana with a secret", "The world's tallest sandwich",
    "A penguin delivering pizza", "A tree that grows phones", "Bigfoot taking a selfie", "A shark in a bathtub",
    "A tiny elephant in a teacup", "A superhero doing taxes", "A unicorn at a job interview", "A castle made of cheese",
    "A mermaid at a gym", "A dinosaur learning to knit", "Rain made of spaghetti", "A clown on a tightrope over lava",
    "A cactus giving a hug", "A sleepy lighthouse", "The last slice of cake", "A spider knitting a scarf",
    "A rocket powered by popcorn", "A dog running for mayor", "An octopus playing drums", "A frog wearing a crown",
    "A time machine made from a fridge", "A bear stealing a picnic", "A tornado of socks", "A baby yeti's first snow",
    "A chef chasing a runaway meatball", "The sun wearing sunglasses", "A bus full of chickens", "A sloth winning a race",
    "A haunted bouncy castle", "A giraffe in an elevator", "Treasure at the bottom of a cereal bowl", "A vampire at the beach",
    "A detective snail", "A pizza with feelings",
  ],
  silly: [
    "A potato with a six-pack", "A toaster falling in love", "Socks plotting a revolution", "A goldfish on a skateboard ramp",
    "A sandwich applying for a mortgage", "A llama with a jetpack", "An avocado doing yoga", "A sneeze that broke the internet",
    "A broccoli bodybuilder", "A burrito in a sleeping bag", "A pigeon stealing a croissant", "A hot dog at a fashion show",
    "A cloud that can't stop sneezing", "A duck in a business suit", "A carrot running from a rabbit", "A pickle at the opera",
    "A walrus doing a TED talk", "Spaghetti trying to escape the pot", "A lamp afraid of the dark", "A cupcake bank robbery",
    "A teapot with a mustache", "A grumpy rainbow", "A hamster driving a monster truck", "A shoe that only walks backwards",
    "A disco ball at a funeral", "A pineapple in witness protection", "A cheese wheel rolling down a mountain", "A snail speeding ticket",
    "An umbrella that rains indoors", "A pancake stack reaching space",
  ],
  animals: [
    "A hedgehog getting a haircut", "A whale in a library", "A flamingo on ice skates", "Kangaroo boxing champion",
    "An owl teaching math", "A raccoon in a tuxedo", "A koala at a rock concert", "A turtle with a racing stripe",
    "A parrot telling secrets", "A camel at the North Pole", "A panda chef", "A bat hanging from a chandelier",
    "A crab with scissors", "A zebra at a crosswalk", "A moose in a canoe", "A seal balancing a birthday cake",
    "A peacock taking a selfie", "A squirrel bank heist", "A polar bear on a sunbed", "A beaver building a skyscraper",
    "A jellyfish disco", "A puppy with a pilot licence", "A cheetah stuck in a slow line", "A goat on a trampoline",
    "An ant carrying a watermelon", "A lion getting his mane braided", "A horse in pyjamas", "A worm with a monocle",
    "A bee at a spelling bee", "A chameleon who forgot his colours",
  ],
};

/** Draws `count` distinct prompts from a pack, avoiding ones already used in this room when possible. */
export function drawPrompts(pack: Settings["pack"], count: number, rng: Rng, avoid: ReadonlySet<string> = new Set()): string[] {
  const all = PACKS[pack];
  const fresh = shuffle(all.filter((p) => !avoid.has(p)), rng);
  const out = fresh.slice(0, count);
  while (out.length < count) out.push(all[rng.int(all.length)]!);
  return out;
}
