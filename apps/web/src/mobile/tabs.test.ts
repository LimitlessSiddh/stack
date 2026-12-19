import { describe, expect, it } from "vitest";
import { hashFor, placeFromHash } from "./tabs.js";

describe("phone tabs", () => {
  it("reads every desktop hash", () => {
    expect(placeFromHash("")).toEqual({ tab: "overview" });
    expect(placeFromHash("#record")).toEqual({ tab: "overview" });
    expect(placeFromHash("#today")).toEqual({ tab: "today" });
    expect(placeFromHash("#plan")).toEqual({ tab: "today" });
    expect(placeFromHash("#health")).toEqual({ tab: "health" });
    expect(placeFromHash("#health/nutrition")).toEqual({ tab: "health" });
    expect(placeFromHash("#journey")).toEqual({ tab: "journey" });
  });

  it("puts Content inside Ideas as the Board", () => {
    expect(placeFromHash("#ideas")).toEqual({ tab: "ideas", view: "vault" });
    expect(placeFromHash("#content")).toEqual({ tab: "ideas", view: "board" });
  });

  it("round-trips every place", () => {
    for (const h of ["", "#today", "#health", "#ideas", "#content", "#journey"])
      expect(hashFor(placeFromHash(h))).toBe(h);
  });
});
