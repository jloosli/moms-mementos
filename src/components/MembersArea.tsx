import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../contexts/AuthContext";
import type { MyEstate, Role } from "../lib/estates";
import { db } from "../lib/firebase";
import { createInvite, revokeInvite } from "../lib/inviteData";
import { inviteEmailError, inviteMessage, mailtoHref, normalizeEmail } from "../lib/invites";
import { useMembersAndInvites } from "../lib/memberHooks";
import { inviteConflict, membersAndInvites } from "../lib/members";

const ROLE_LABEL: Record<Role, string> = { member: "Member", estateAdmin: "Estate Admin" };

/** Members area of the Estate admin page (first cut): invite, list, revoke. */
export default function MembersArea({ estate }: { estate: MyEstate }) {
  const { user } = useAuth();
  const { members, invites, loading, error } = useMembersAndInvites(estate.id);
  const rows = useMemo(() => membersAndInvites(members, invites), [members, invites]);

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
      await createInvite(db, estate.id, { email: address, role, invitedBy: user.uid });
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
      await revokeInvite(db, estate.id, address);
      if (sent?.email === address) setSent(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not revoke the Invite.");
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

      {error ? (
        <p className="text-sm text-red-600">Could not load Members: {error}</p>
      ) : loading ? (
        <div className="text-gray-500 text-sm">Loading...</div>
      ) : (
        <div className="bg-white rounded-lg border overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-700">Name</th>
                <th className="px-4 py-3 font-medium text-gray-700">Email</th>
                <th className="px-4 py-3 font-medium text-gray-700">Role</th>
                <th className="px-4 py-3 font-medium text-gray-700"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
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
                  <td className="px-4 py-3 text-gray-600">{ROLE_LABEL[row.role]}</td>
                  <td className="px-4 py-3 text-right">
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
    </section>
  );
}
