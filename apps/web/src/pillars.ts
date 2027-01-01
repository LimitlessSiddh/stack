import { Activity, Brain, Briefcase, Heart, type LucideIcon } from "lucide-react";
import type { Pillar } from "@stack/core";

/** How each daily win looks and what its quick adds are, the same on the Mac and the phone. */
export const PILLAR_ICON: Record<Pillar, LucideIcon> = {
  ex: Activity,
  ment: Brain,
  work: Briefcase,
  grat: Heart,
};

/** Amounts: minutes for physical and mental, hours for financial, nothing for spiritual. */
export const QUICK: Record<Pillar, [string, number][]> = {
  ex: [
    ["Gym", 60],
    ["Run", 30],
    ["Walk", 30],
    ["Sport", 60],
  ],
  ment: [
    ["Read", 20],
    ["Write", 20],
    ["Create", 30],
  ],
  work: [
    ["Tutoring", 1],
    ["Flow", 1],
    ["Betting content", 1],
    ["Investing", 1],
  ],
  grat: [
    ["Gratitude", 0],
    ["Prayer", 0],
    ["Meditation", 0],
    ["Visualization", 0],
    ["Family time", 0],
    ["Helped someone", 0],
  ],
};

export const SPIRITUAL_HINT = "What filled you up today?";
