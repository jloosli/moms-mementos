import { describe, expect, it } from "vitest";
import { inviteEmailError, inviteMessage, mailtoHref, normalizeEmail } from "./invites";

describe("normalizeEmail", () => {
  it("trims and lower-cases, so Foo@Example.com and foo@example.com are one Invite", () => {
    expect(normalizeEmail("  Foo@Example.COM ")).toBe("foo@example.com");
  });
});

describe("inviteEmailError", () => {
  it("accepts an ordinary address", () => {
    expect(inviteEmailError("ann.smith+mementos@example.co.uk")).toBeNull();
  });
  it("rejects empty or malformed addresses", () => {
    expect(inviteEmailError("")).toMatch(/enter an email/i);
    expect(inviteEmailError("ann")).toMatch(/valid email/i);
    expect(inviteEmailError("ann@example")).toMatch(/valid email/i);
    expect(inviteEmailError("a b@example.com")).toMatch(/valid email/i);
    expect(inviteEmailError("a/b@example.com")).toMatch(/valid email/i);
  });
});

describe("inviteMessage", () => {
  it("names the Estate, the role, the address to sign in with, and links to /e/{slug}", () => {
    const m = inviteMessage({
      estateName: "Portia Loosli",
      slug: "portia",
      email: "foo@example.com",
      role: "member",
      appUrl: "https://app.test/",
    });
    expect(m.subject).toBe("You're invited to Portia Loosli on Mom's Mementos");
    expect(m.body).toBe(
      [
        "You've been invited to \"Portia Loosli\" on Mom's Mementos, where you can browse the Items and say which ones they'd like.",
        "",
        "Sign in with foo@example.com (Google or an emailed sign-in link) at https://app.test/e/portia",
      ].join("\n"),
    );
  });

  it("says when the Invite is for an Estate Admin", () => {
    const m = inviteMessage({ estateName: "Smith", slug: "smith", email: "a@b.co", role: "estateAdmin", appUrl: "https://app.test" });
    expect(m.body).toContain('invited to help run "Smith" on Mom\'s Mementos as an Estate Admin');
    expect(m.body).toContain("https://app.test/e/smith");
  });
});

describe("mailtoHref", () => {
  it("addresses the Invite and percent-encodes subject and body", () => {
    expect(mailtoHref({ email: "foo@example.com", subject: "Hi & welcome", body: "Line 1\nLine 2?" })).toBe(
      "mailto:foo@example.com?subject=Hi%20%26%20welcome&body=Line%201%0D%0ALine%202%3F",
    );
  });

  it("percent-encodes the address, keeping its @", () => {
    expect(mailtoHref({ email: "ann#family@example.com", subject: "s", body: "b" })).toBe(
      "mailto:ann%23family@example.com?subject=s&body=b",
    );
  });
});
