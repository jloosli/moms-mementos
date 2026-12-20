import { useState } from "react";
import type { EstateLists, GalleryItem } from "../lib/gallery";
import {
  addListEntry,
  ListEntryInUseError,
  removeListEntry,
  renameListEntry,
  usedByMessage,
  type ListName,
} from "../lib/itemAdmin";
import { itemStore } from "../lib/itemStore";
import { listUsage } from "../lib/listUsage";

/** Categories & Locations: add, rename and remove entries. Entries in use can't be removed. */
export default function ListsManager({ estateId, lists, items }: { estateId: string; lists: EstateLists; items: GalleryItem[] }) {
  const usage = listUsage(items);
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <ListEditor title="Categories" list="categories" estateId={estateId} entries={lists.categories} usage={usage.categories} />
      <ListEditor title="Locations" list="locations" estateId={estateId} entries={lists.locations} usage={usage.locations} />
    </div>
  );
}

function ListEditor({
  title,
  list,
  estateId,
  entries,
  usage,
}: {
  title: string;
  list: ListName;
  estateId: string;
  entries: Record<string, string>;
  usage: Record<string, number>;
}) {
  const store = itemStore(estateId);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sorted = Object.entries(entries).sort((a, b) => a[1].localeCompare(b[1]));

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      if (!(err instanceof ListEntryInUseError)) console.error(err);
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
      return false;
    }
  }

  return (
    <section className="bg-white rounded-lg border p-4">
      <h4 className="font-semibold text-gray-900 mb-3">{title}</h4>
      <ul className="divide-y text-sm mb-3">
        {sorted.map(([id, name]) => {
          const used = usage[id] ?? 0;
          return (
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
                    onClick={async () => (await run(() => renameListEntry(store, list, id, editing.name))) && setEditing(null)}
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
                  <span className="text-xs text-gray-500">{used > 0 ? usedByMessage(used) : "Unused"}</span>
                  <button onClick={() => setEditing({ id, name })} className="text-purple-700 hover:underline cursor-pointer">
                    Rename
                  </button>
                  <button
                    onClick={() => run(() => removeListEntry(store, list, id))}
                    disabled={used > 0}
                    title={used > 0 ? usedByMessage(used) : undefined}
                    className="text-red-700 hover:underline cursor-pointer disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed"
                  >
                    Remove
                  </button>
                </>
              )}
            </li>
          );
        })}
        {sorted.length === 0 && <li className="py-2 text-gray-500">None yet.</li>}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => addListEntry(store, list, newName))) setNewName("");
        }}
      >
        <input
          aria-label={`New ${title.toLowerCase().replace(/ies$/, "y").replace(/s$/, "")}`}
          placeholder="Add new…"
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
