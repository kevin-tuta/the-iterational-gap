import { z } from "zod";
import { LIMITS } from "./limits.js";

export const PROMPT_SOURCES = ["players", "packs", "mix"] as const;
export const VOTING_MODES = ["reactions", "favourite", "both", "none"] as const;
export const PROMPT_PACKS = ["classic", "silly", "animals"] as const;

export const SettingsSchema = z.object({
  /** Steps per chain including the opening prompt. Capped at the player count and 10. */
  generations: z.number().int().min(LIMITS.minGenerations).max(LIMITS.maxGenerations),
  promptSeconds: z.number().int().min(15).max(180),
  drawSeconds: z.number().int().min(20).max(600),
  guessSeconds: z.number().int().min(10).max(180),
  promptSource: z.enum(PROMPT_SOURCES),
  pack: z.enum(PROMPT_PACKS),
  voting: z.enum(VOTING_MODES),
  familyMode: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export type PromptSource = Settings["promptSource"];
export type VotingMode = Settings["voting"];

export const DEFAULT_SETTINGS: Settings = {
  generations: 8,
  promptSeconds: 45,
  drawSeconds: 90,
  guessSeconds: 40,
  promptSource: "mix",
  pack: "classic",
  voting: "both",
  familyMode: false,
};

export function votingHasReactions(v: VotingMode): boolean {
  return v === "reactions" || v === "both";
}
export function votingHasFavourite(v: VotingMode): boolean {
  return v === "favourite" || v === "both";
}
