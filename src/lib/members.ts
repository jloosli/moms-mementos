import type { Role } from "./estates";
import type { PendingInvite } from "./inviteData";
import { normalizeEmail } from "./invites";

export interface MemberRecord {
  uid: string;
  displayName: string;
  email: string;
  role: Role;
  /** The Member's Family Group, if any. */
  familyGroupId?: string | null;
}

/** One row of the Members area: a Member or a pending Invite. */
export type MemberRow =
  | { kind: "member"; key: string; uid: string; label: string; email: string; role: Role; interestCount: number; familyGroupId: string | null }
  | { kind: "invite"; key: string; label: string; email: string; role: Role };

const byLabel = (a: MemberRow, b: MemberRow) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" });

/**
 * Members and pending Invites in one list, by name (or email),
 * case-insensitively. Members carry their Interest count.
 */
export function membersAndInvites(
  members: MemberRecord[],
  invites: PendingInvite[],
  interestCounts: Map<string, number> = new Map(),
): MemberRow[] {
  const rows: MemberRow[] = [
    ...members.map((m) => ({
      kind: "member" as const,
      key: `member:${m.uid}`,
      uid: m.uid,
      label: m.displayName || m.email,
      email: m.email,
      role: m.role,
      interestCount: interestCounts.get(m.uid) ?? 0,
      familyGroupId: m.familyGroupId ?? null,
    })),
    ...invites.map((i) => ({
      kind: "invite" as const,
      key: `invite:${i.email}`,
      label: i.email,
      email: i.email,
      role: i.role,
    })),
  ];
  return rows.sort(byLabel);
}

/** How many Members each Family Group has, by group ID. */
export function membersPerFamilyGroup(rows: MemberRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.kind === "member" && row.familyGroupId) counts.set(row.familyGroupId, (counts.get(row.familyGroupId) ?? 0) + 1);
  }
  return counts;
}

/** Family Groups (ID -> name) for a picker, by name. */
export function familyGroupOptions(groups: Record<string, string>): { id: string; name: string }[] {
  return Object.entries(groups)
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** Interests per Member uid. */
export function interestCountsByUid(interests: { uid: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { uid } of interests) counts.set(uid, (counts.get(uid) ?? 0) + 1);
  return counts;
}

export type MemberSort = "name" | "email" | "role" | "interests";

export const MEMBER_SORTS: { value: MemberSort; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "role", label: "Role" },
  { value: "interests", label: "Interest count" },
];

const interestsOf = (row: MemberRow) => (row.kind === "member" ? row.interestCount : 0);

const COMPARE: Record<MemberSort, (a: MemberRow, b: MemberRow) => number> = {
  name: byLabel,
  email: (a, b) => a.email.localeCompare(b.email, undefined, { sensitivity: "base" }) || byLabel(a, b),
  role: (a, b) => Number(b.role === "estateAdmin") - Number(a.role === "estateAdmin") || byLabel(a, b),
  interests: (a, b) => interestsOf(b) - interestsOf(a) || byLabel(a, b),
};

/** The rows matching a name/email search, in the chosen order. */
export function visibleRows(rows: MemberRow[], { search, sort }: { search: string; sort: MemberSort }): MemberRow[] {
  const q = search.trim().toLowerCase();
  return rows
    .filter((r) => !q || r.label.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
    .sort(COMPARE[sort]);
}

/** Member email addresses (not pending Invites), for a BCC line. */
export function memberEmails(rows: MemberRow[]): string {
  return rows
    .filter((r) => r.kind === "member" && r.email)
    .map((r) => r.email)
    .join(", ");
}

const interests = (n: number) => `${n} Interest${n === 1 ? "" : "s"}`;

export function removeConfirmation(name: string, interestCount: number): string {
  return `Remove ${name} from this Estate? ${
    interestCount === 0 ? "They have no Interests." : `Their ${interests(interestCount)} will be deleted.`
  }`;
}

export function leaveConfirmation(estateName: string, interestCount: number): string {
  const what = interestCount === 0 ? "You have no Interests here" : `Your ${interests(interestCount)} will be deleted`;
  return `Leave ${estateName}? ${what}, and you can only come back through a new Invite.`;
}

/** Why a (normalized) address can't be invited again, or null. */
export function inviteConflict(rows: MemberRow[], email: string): string | null {
  const row = rows.find((r) => normalizeEmail(r.email) === email);
  if (!row) return null;
  return row.kind === "member" ? `${email} is already a Member.` : `${email} already has a pending Invite.`;
}
