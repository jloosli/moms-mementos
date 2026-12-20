import { describe, expect, it } from "vitest";
import { settingsPatch } from "./estateSettings";

const current = { name: "Portia Loosli", welcomeNote: "", interestsOpen: true };

describe("settingsPatch", () => {
  it("returns only the settings that changed", () => {
    expect(settingsPatch(current, { ...current, interestsOpen: false })).toEqual({
      ok: true,
      patch: { interestsOpen: false },
    });
  });

  it("trims the name and welcome note", () => {
    expect(settingsPatch(current, { name: "  Portia L  ", welcomeNote: "  Hello\nall  ", interestsOpen: true })).toEqual({
      ok: true,
      patch: { name: "Portia L", welcomeNote: "Hello\nall" },
    });
  });

  it("is empty when nothing changed (whitespace only counts as unchanged)", () => {
    expect(settingsPatch(current, { ...current, name: "Portia Loosli " })).toEqual({ ok: true, patch: {} });
  });

  it("rejects a blank name", () => {
    expect(settingsPatch(current, { ...current, name: "   " })).toEqual({ ok: false, error: "The Estate needs a name." });
  });

  it("clears the welcome note to an empty string", () => {
    expect(settingsPatch({ ...current, welcomeNote: "Hi" }, { ...current, welcomeNote: " " })).toEqual({
      ok: true,
      patch: { welcomeNote: "" },
    });
  });
});
