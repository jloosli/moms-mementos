import { describe, expect, it } from "vitest";
import {
  interestCountsByUid,
  inviteConflict,
  leaveConfirmation,
  memberEmails,
  membersAndInvites,
  removeConfirmation,
  visibleRows,
  familyGroupOptions,
  membersPerFamilyGroup,
} from "./members";

const members = [
  { uid: "u2", displayName: "zed", email: "zed@example.com", role: "member" as const },
  { uid: "u1", displayName: "", email: "Bea@Example.com", role: "estateAdmin" as const },
];
const invites = [{ email: "amy@example.com", role: "member" as const }];

describe("membersAndInvites", () => {
  it("lists Members and pending Invites together, by name or email, case-insensitively", () => {
    expect(membersAndInvites(members, invites)).toEqual([
      { kind: "invite", key: "invite:amy@example.com", label: "amy@example.com", email: "amy@example.com", role: "member" },
      { kind: "member", key: "member:u1", uid: "u1", label: "Bea@Example.com", email: "Bea@Example.com", role: "estateAdmin", interestCount: 0, familyGroupId: null },
      { kind: "member", key: "member:u2", uid: "u2", label: "zed", email: "zed@example.com", role: "member", interestCount: 0, familyGroupId: null },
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

describe("interest counts, search, sort and emails", () => {
  const counts = new Map([["u2", 3]]);
  const rows = membersAndInvites(members, invites, counts);

  it("gives each Member their Interest count (0 when none)", () => {
    expect(rows.filter((r) => r.kind === "member").map((r) => [r.key, r.interestCount])).toEqual([
      ["member:u1", 0],
      ["member:u2", 3],
    ]);
  });

  it("searches by name or email, case-insensitively", () => {
    expect(visibleRows(rows, { search: "ZED", sort: "name" }).map((r) => r.key)).toEqual(["member:u2"]);
    expect(visibleRows(rows, { search: "example.com", sort: "name" })).toHaveLength(3);
    expect(visibleRows(rows, { search: "amy", sort: "name" }).map((r) => r.key)).toEqual(["invite:amy@example.com"]);
  });

  it("sorts by email, role (Estate Admins first) or Interest count (highest first)", () => {
    expect(visibleRows(rows, { search: "", sort: "email" }).map((r) => r.key)).toEqual([
      "invite:amy@example.com", "member:u1", "member:u2",
    ]);
    expect(visibleRows(rows, { search: "", sort: "role" }).map((r) => r.key)).toEqual([
      "member:u1", "invite:amy@example.com", "member:u2",
    ]);
    expect(visibleRows(rows, { search: "", sort: "interests" }).map((r) => r.key)).toEqual([
      "member:u2", "invite:amy@example.com", "member:u1",
    ]);
  });

  it("copies Member emails (not pending Invites) for BCC, comma-separated", () => {
    expect(memberEmails(rows)).toBe("Bea@Example.com, zed@example.com");
  });
});

describe("interestCountsByUid", () => {
  it("counts Interests per Member", () => {
    const counts = interestCountsByUid([{ uid: "a" }, { uid: "b" }, { uid: "a" }]);
    expect(Object.fromEntries(counts)).toEqual({ a: 2, b: 1 });
  });
});

describe("removeConfirmation", () => {
  it("states the Interest count that will be deleted", () => {
    expect(removeConfirmation("Zed", 3)).toBe("Remove Zed from this Estate? Their 3 Interests will be deleted.");
    expect(removeConfirmation("Zed", 1)).toBe("Remove Zed from this Estate? Their 1 Interest will be deleted.");
    expect(removeConfirmation("Zed", 0)).toBe("Remove Zed from this Estate? They have no Interests.");
  });
  it("words leaving the same way", () => {
    expect(leaveConfirmation("Portia Loosli", 2)).toBe(
      "Leave Portia Loosli? Your 2 Interests will be deleted, and you can only come back through a new Invite.",
    );
  });
});

describe("Family Groups in the Members list", () => {
  const grouped = [
    { uid: "a", displayName: "Ann", email: "a@example.com", role: "member" as const, familyGroupId: "g1" },
    { uid: "b", displayName: "Ben", email: "b@example.com", role: "member" as const, familyGroupId: "g1" },
    { uid: "c", displayName: "Cy", email: "c@example.com", role: "member" as const, familyGroupId: "g2" },
    { uid: "d", displayName: "Di", email: "d@example.com", role: "member" as const },
  ];
  const rows = membersAndInvites(grouped, invites);

  it("each Member row carries its Family Group, or null when ungrouped", () => {
    const byUid = Object.fromEntries(rows.flatMap((r) => (r.kind === "member" ? [[r.uid, r.familyGroupId]] : [])));
    expect(byUid).toEqual({ a: "g1", b: "g1", c: "g2", d: null });
  });

  it("counts Members per Family Group (ungrouped Members and Invites aren't counted)", () => {
    expect(membersPerFamilyGroup(rows)).toEqual(new Map([["g1", 2], ["g2", 1]]));
  });

  it("offers the groups in the picker by name, case-insensitively", () => {
    expect(familyGroupOptions({ g1: "smith", g2: "Jane's family", g3: "Adams" })).toEqual([
      { id: "g3", name: "Adams" },
      { id: "g2", name: "Jane's family" },
      { id: "g1", name: "smith" },
    ]);
  });
});
