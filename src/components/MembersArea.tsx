import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../contexts/AuthContext";
import type { MyEstate, Role } from "../lib/estates";
import { db } from "../lib/firebase";
import { createInvite, revokeInvite } from "../lib/inviteData";
import { inviteEmailError, inviteMessage, mailtoHref, normalizeEmail } from "../lib/invites";
import { changeMemberRole, removeMember } from "../lib/memberCalls";
import { useMembersAndInvites } from "../lib/memberHooks";
import { useFamilyGroups } from "../lib/estateHooks";
import { setMemberFamilyGroup } from "../lib/familyGroups";
import FamilyGroupsManager from "./FamilyGroupsManager";
import {
  MEMBER_SORTS,
  inviteConflict,
  memberEmails,
  membersAndInvites,
  removeConfirmation,
  visibleRows,
  type MemberRow,
  type MemberSort,
} from "../lib/members";
import { byName } from "../lib/names";

const ROLE_LABEL: Record<Role, string> = { member: "Member", estateAdmin: "Estate Admin" };

/**
 * Members area of the Estate admin page: one sortable, searchable list of
 * Members and pending Invites; invite, revoke, change role, remove, and copy
 * Member emails. Members never see this list (rules allow Estate Admins only).
 */
export default function MembersArea({ estate }: { estate: MyEstate }) {
  const { user } = useAuth();
  const { members, invites, interestCounts, loading, error } = useMembersAndInvites(estate.id);
  const rows = useMemo(() => membersAndInvites(members, invites, interestCounts), [members, invites, interestCounts]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<MemberSort>("name");
  const shown = useMemo(() => visibleRows(rows, { search, sort }), [rows, search, sort]);
  const groups = useFamilyGroups(estate.id);
  const groupOptions = useMemo(() => byName(groups), [groups]);
  const [pendingUid, setPendingUid] = useState<string | null>(null);
  const [emailsCopied, setEmailsCopied] = useState(false);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ email: string; subject: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    const address = normalizeEmail(email);
    const problem = inviteEmailError(address) ?? inviteConflict(rows, address);
    if (problem) {
      setFormError(problem);
      return;
    }
    if (!user) return;
    setBusy(true);
    setFormError(null);
    try {
      await createInvite({ db, estateId: estate.id }, { email: address, role, invitedBy: user.uid });
      const message = inviteMessage({
        estateName: estate.name,
        slug: estate.slug,
        email: address,
        role,
        appUrl: window.location.origin,
      });
      setSent({ email: address, ...message });
      setCopied(false);
      setEmail("");
      setRole("member");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create the Invite.");
    } finally {
      setBusy(false);
    }
  }

  async function onCopy() {
    if (!sent) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${sent.subject}\n\n${sent.body}`);
      setCopied(true);
    } catch {
      setFormError("Couldn't copy to the clipboard.");
    }
  }

  async function onRevoke(address: string) {
    if (!window.confirm(`Revoke the Invite for ${address}?`)) return;
    try {
      await revokeInvite({ db, estateId: estate.id }, address);
      if (sent?.email === address) setSent(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not revoke the Invite.");
    }
  }

  async function onChangeRole(row: Extract<MemberRow, { kind: "member" }>, role: Role) {
    if (role === row.role) return;
    if (row.uid === user?.uid && role === "member" && !window.confirm("Give up your Estate Admin role?")) return;
    setPendingUid(row.uid);
    setFormError(null);
    try {
      await changeMemberRole(estate.id, row.uid, role);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not change the role.");
    } finally {
      setPendingUid(null);
    }
  }

  async function onSetFamilyGroup(row: Extract<MemberRow, { kind: "member" }>, groupId: string | null) {
    setPendingUid(row.uid);
    setFormError(null);
    try {
      await setMemberFamilyGroup({ db, estateId: estate.id }, row.uid, groupId);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not change the Family Group.");
    } finally {
      setPendingUid(null);
    }
  }

  async function onRemove(row: Extract<MemberRow, { kind: "member" }>) {
    if (!window.confirm(removeConfirmation(row.label, row.interestCount))) return;
    setPendingUid(row.uid);
    setFormError(null);
    try {
      await removeMember(estate.id, row.uid);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not remove the Member.");
    } finally {
      setPendingUid(null);
    }
  }

  async function onCopyEmails() {
    try {
      await navigator.clipboard.writeText(memberEmails(rows));
      setEmailsCopied(true);
    } catch {
      setFormError("Couldn't copy to the clipboard.");
    }
  }

  return (
    <section className="mb-10">
      <h3 className="text-xl font-bold text-gray-900 mb-3">Members</h3>

      <form onSubmit={onInvite} className="flex flex-wrap gap-3 items-center mb-3">
        <label htmlFor="invite-email" className="sr-only">
          Email address to invite
        </label>
        <input
          id="invite-email"
          type="email"
          placeholder="Email address to invite"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm flex-1 min-w-[220px] focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <label htmlFor="invite-role" className="sr-only">
          Role
        </label>
        <select
          id="invite-role"
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
        >
          <option value="member">Member</option>
          <option value="estateAdmin">Estate Admin</option>
        </select>
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 disabled:opacity-50 cursor-pointer"
        >
          {busy ? "Inviting..." : "Invite"}
        </button>
      </form>
      {formError && <p className="text-sm text-red-600 mb-3">{formError}</p>}

      {sent && (
        <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 mb-4 text-sm">
          <p className="text-gray-800 mb-2">
            Invite created for <span className="font-medium">{sent.email}</span>. Send them the invite message:
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={onCopy}
              className="px-3 py-1.5 bg-white border border-purple-300 rounded text-purple-800 hover:bg-purple-100 cursor-pointer"
            >
              {copied ? "Copied" : "Copy invite message"}
            </button>
            <a
              href={mailtoHref(sent)}
              className="px-3 py-1.5 bg-white border border-purple-300 rounded text-purple-800 hover:bg-purple-100"
            >
              Open in email
            </a>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center mb-3">
        <label htmlFor="member-search" className="sr-only">
          Search Members
        </label>
        <input
          id="member-search"
          type="search"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm flex-1 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
        <label htmlFor="member-sort" className="text-sm text-gray-600">
          Sort by
        </label>
        <select
          id="member-sort"
          value={sort}
          onChange={(e) => setSort(e.target.value as MemberSort)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
        >
          {MEMBER_SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          onClick={onCopyEmails}
          onBlur={() => setEmailsCopied(false)}
          className="px-3 py-2 bg-white border border-purple-300 rounded-lg text-sm text-purple-800 hover:bg-purple-50 cursor-pointer"
        >
          {emailsCopied ? "Copied" : "Copy Member emails"}
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-600">Could not load Members: {error}</p>
      ) : loading ? (
        <div className="text-gray-500 text-sm">Loading...</div>
      ) : (
        <div className="relative bg-white rounded-lg border overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-700">Name</th>
                <th className="px-4 py-3 font-medium text-gray-700">Email</th>
                <th className="px-4 py-3 font-medium text-gray-700">Role</th>
                <th className="px-4 py-3 font-medium text-gray-700">Family Group</th>
                <th className="px-4 py-3 font-medium text-gray-700 text-center">Interests</th>
                <th className="px-4 py-3 font-medium text-gray-700"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                    {search ? "No Members match." : "No Members yet."}
                  </td>
                </tr>
              )}
              {shown.map((row) => (
                <tr key={row.key}>
                  <td className="px-4 py-3 text-gray-900">
                    {row.kind === "member" ? (
                      row.label
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800">
                        Invite pending
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{row.email}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.kind === "member" ? (
                      <select
                        aria-label={`Role of ${row.label}`}
                        value={row.role}
                        disabled={pendingUid === row.uid}
                        onChange={(e) => onChangeRole(row, e.target.value as Role)}
                        className="px-2 py-1 border border-gray-300 rounded text-sm bg-white disabled:opacity-50"
                      >
                        <option value="member">{ROLE_LABEL.member}</option>
                        <option value="estateAdmin">{ROLE_LABEL.estateAdmin}</option>
                      </select>
                    ) : (
                      ROLE_LABEL[row.role]
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.kind === "member" && (
                      <select
                        aria-label={`Family Group of ${row.label}`}
                        value={row.familyGroupId && groups[row.familyGroupId] !== undefined ? row.familyGroupId : ""}
                        disabled={pendingUid === row.uid}
                        onChange={(e) => onSetFamilyGroup(row, e.target.value || null)}
                        className="px-2 py-1 border border-gray-300 rounded text-sm bg-white disabled:opacity-50"
                      >
                        <option value="">None</option>
                        {groupOptions.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center text-gray-600">
                    {row.kind === "member" ? row.interestCount : ""}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.kind === "member" && (
                      <button
                        onClick={() => onRemove(row)}
                        disabled={pendingUid === row.uid}
                        className="text-sm text-red-700 hover:text-red-900 underline cursor-pointer disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                    {row.kind === "invite" && (
                      <button
                        onClick={() => onRevoke(row.email)}
                        className="text-sm text-red-700 hover:text-red-900 underline cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <FamilyGroupsManager estateId={estate.id} groups={groups} rows={rows} />
    </section>
  );
}
