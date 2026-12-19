/** The five phone tabs. Content lives inside Ideas as the Board view. */
export type Tab = "overview" | "today" | "health" | "ideas" | "journey";
export type IdeasView = "vault" | "board";

export interface Place {
  tab: Tab;
  /** only for the Ideas tab */
  view?: IdeasView;
}

export const TABS: { id: Tab; name: string }[] = [
  { id: "overview", name: "Overview" },
  { id: "today", name: "Today" },
  { id: "health", name: "Health" },
  { id: "ideas", name: "Ideas" },
  { id: "journey", name: "Journey" },
];

/** Reads the same hashes as the desktop app, so a link works on both. */
export function placeFromHash(hash: string): Place {
  switch (hash.replace(/^#/, "")) {
    case "today":
    case "plan":
      return { tab: "today" };
    case "health":
    case "health/body":
    case "health/nutrition":
      return { tab: "health" };
    case "ideas":
      return { tab: "ideas", view: "vault" };
    case "content":
      return { tab: "ideas", view: "board" };
    case "journey":
      return { tab: "journey" };
    default:
      return { tab: "overview" };
  }
}

/** The hash for a place, matching the desktop pages ("" is Overview). */
export function hashFor(p: Place): string {
  if (p.tab === "overview") return "";
  if (p.tab === "ideas") return p.view === "board" ? "#content" : "#ideas";
  return `#${p.tab}`;
}
