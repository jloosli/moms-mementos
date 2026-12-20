import { describe, expect, it } from "vitest";
import { inviteMessage, slugError } from "./slug";

describe("slugError", () => {
  it.each(["portia", "smith-family", "estate-2", "a"])("accepts %s", (slug) => {
    expect(slugError(slug)).toBeNull();
  });

  it.each([
    ["", /empty/i],
    ["Portia", /lowercase/i],
    ["smith family", /lowercase/i],
    ["smith_family", /lowercase/i],
    ["-smith", /hyphen/i],
    ["smith-", /hyphen/i],
    ["smith--family", /hyphen/i],
  ])("rejects %j", (slug, message) => {
    expect(slugError(slug)).toMatch(message);
  });
});

describe("inviteMessage", () => {
  it("names the Estate and links to /e/{slug}", () => {
    const msg = inviteMessage({ estateName: "Portia Loosli", slug: "portia", appUrl: "https://example.web.app" });
    expect(msg).toContain("Portia Loosli");
    expect(msg).toContain("https://example.web.app/e/portia");
  });
});
