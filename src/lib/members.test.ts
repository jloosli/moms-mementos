import { describe, expect, it } from "vitest";
import { inviteConflict, membersAndInvites } from "./members";

const members = [
  { uid: "u2", displayName: "zed", email: "zed@example.com", role: "member" as const },
  { uid: "u1", displayName: "", email: "Bea@Example.com", role: "estateAdmin" as const },
];
const invites = [{ email: "amy@example.com", role: "member" as const }];

describe("membersAndInvites", () => {
  it("lists Members and pending Invites together, by name or email, case-insensitively", () => {
    expect(membersAndInvites(members, invites)).toEqual([
      { kind: "invite", key: "invite:amy@example.com", label: "amy@example.com", email: "amy@example.com", role: "member" },
      { kind: "member", key: "member:u1", label: "Bea@Example.com", email: "Bea@Example.com", role: "estateAdmin" },
      { kind: "member", key: "member:u2", label: "zed", email: "zed@example.com", role: "member" },
    ]);
  });
});

describe("inviteConflict", () => {
  const rows = membersAndInvites(members, invites);
  it("explains why an address that is already a Member or invited can't be invited again", () => {
    expect(inviteConflict(rows, "bea@example.com")).toBe("bea@example.com is already a Member.");
    expect(inviteConflict(rows, "amy@example.com")).toBe("amy@example.com already has a pending Invite.");
  });
  it("is null for a new address", () => {
    expect(inviteConflict(rows, "new@example.com")).toBeNull();
  });
});
