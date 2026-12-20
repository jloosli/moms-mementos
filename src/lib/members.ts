import type { Role } from "./estates";
import type { PendingInvite } from "./inviteData";
import { normalizeEmail } from "./invites";

export interface MemberRecord {
  uid: string;
  displayName: string;
  email: string;
  role: Role;
}

/** One row of the Members area: a Member or a pending Invite. */
export type MemberRow =
  | { kind: "member"; key: string; label: string; email: string; role: Role }
  | { kind: "invite"; key: string; label: string; email: string; role: Role };

/** Members and pending Invites in one list, by name (or email), case-insensitively. */
export function membersAndInvites(members: MemberRecord[], invites: PendingInvite[]): MemberRow[] {
  const rows: MemberRow[] = [
    ...members.map((m) => ({
      kind: "member" as const,
      key: `member:${m.uid}`,
      label: m.displayName || m.email,
      email: m.email,
      role: m.role,
    })),
    ...invites.map((i) => ({
      kind: "invite" as const,
      key: `invite:${i.email}`,
      label: i.email,
      email: i.email,
      role: i.role,
    })),
  ];
  return rows.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
}

/** Why a (normalized) address can't be invited again, or null. */
export function inviteConflict(rows: MemberRow[], email: string): string | null {
  const row = rows.find((r) => normalizeEmail(r.email) === email);
  if (!row) return null;
  return row.kind === "member" ? `${email} is already a Member.` : `${email} already has a pending Invite.`;
}
