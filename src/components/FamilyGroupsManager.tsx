import { useState } from "react";
import { db } from "../lib/firebase";
import {
  createFamilyGroup,
  deleteFamilyGroup,
  FamilyGroupIsRecipientError,
  renameFamilyGroup,
} from "../lib/familyGroups";
import type { MemberRow } from "../lib/members";
import { membersPerFamilyGroup } from "../lib/members";
import { byName, type NamesById } from "../lib/names";

const membersLabel = (n: number) => `${n} Member${n === 1 ? "" : "s"}`;

/**
 * Family Groups of an Estate: create, rename and delete. Members are put in
 * a group with the picker in the Members list. A group that is a Recipient
 * can't be deleted; deleting any other group makes its Members ungrouped.
 */
export default function FamilyGroupsManager({
  estateId,
  groups,
  rows,
}: {
  estateId: string;
  groups: NamesById;
  rows: MemberRow[];
}) {
  const store = { db, estateId };
  const counts = membersPerFamilyGroup(rows);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      if (!(err instanceof FamilyGroupIsRecipientError)) console.error(err);
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
      return false;
    }
  }

  function onDelete(id: string, name: string) {
    const n = counts.get(id) ?? 0;
    const what = n === 0 ? "" : ` Its ${membersLabel(n)} will have no Family Group.`;
    if (!window.confirm(`Delete the Family Group "${name}"?${what}`)) return;
    void run(() => deleteFamilyGroup(store, id));
  }

  return (
    <section className="bg-white rounded-lg border p-4 mt-4">
      <h4 className="font-semibold text-gray-900 mb-3">Family Groups</h4>
      <ul className="divide-y text-sm mb-3">
        {byName(groups).map(({ id, name }) => (
          <li key={id} className="py-2 flex items-center gap-2">
            {editing?.id === id ? (
              <>
                <input
                  aria-label={`Rename ${name}`}
                  value={editing.name}
                  onChange={(e) => setEditing({ id, name: e.target.value })}
                  className="flex-1 px-2 py-1 border rounded"
                  autoFocus
                />
                <button
                  onClick={async () => (await run(() => renameFamilyGroup(store, id, editing.name))) && setEditing(null)}
                  className="text-purple-700 hover:underline cursor-pointer"
                >
                  Save
                </button>
                <button onClick={() => setEditing(null)} className="text-gray-500 hover:underline cursor-pointer">
                  Cancel
                </button>
              </>
            ) : (
              <>
                <span className="flex-1">{name}</span>
                <span className="text-xs text-gray-500">{membersLabel(counts.get(id) ?? 0)}</span>
                <button onClick={() => setEditing({ id, name })} className="text-purple-700 hover:underline cursor-pointer">
                  Rename
                </button>
                <button onClick={() => onDelete(id, name)} className="text-red-700 hover:underline cursor-pointer">
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
        {Object.keys(groups).length === 0 && <li className="py-2 text-gray-500">No Family Groups yet.</li>}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => createFamilyGroup(store, newName))) setNewName("");
        }}
      >
        <input
          aria-label="New Family Group"
          placeholder="New Family Group, e.g. Jane's family"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
        />
        <button type="submit" className="px-3 py-1.5 rounded-lg bg-purple-700 text-white text-sm cursor-pointer">
          Add
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}
