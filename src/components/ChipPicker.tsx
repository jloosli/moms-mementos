import { useState } from "react";
import { addListEntry, type ListName } from "../lib/itemAdmin";
import { itemStore } from "../lib/itemStore";
import { byName, type NamesById } from "../lib/names";

interface ChipPickerProps {
  label: string;
  list: ListName;
  entries: NamesById;
  value: string | null;
  onChange: (id: string | null) => void;
  estateId: string;
  disabled?: boolean;
}

/** A Category or Location picked from tappable chips, with "+ New". Tapping the picked chip clears it. */
export default function ChipPicker({ label, list, entries, value, onChange, estateId, disabled }: ChipPickerProps) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function add() {
    setError(null);
    setSaving(true);
    try {
      const id = await addListEntry(itemStore(estateId), list, name);
      onChange(id);
      setAdding(false);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add it.");
    } finally {
      setSaving(false);
    }
  }

  const chip = "shrink-0 px-3 py-2 rounded-full text-sm border cursor-pointer disabled:opacity-50";
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-medium text-gray-700 mb-1">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {byName(entries).map((e) => (
          <button
            key={e.id}
            type="button"
            aria-pressed={value === e.id}
            onClick={() => onChange(value === e.id ? null : e.id)}
            className={`${chip} ${value === e.id ? "bg-purple-700 text-white border-purple-700" : "bg-white text-gray-800 border-gray-300"}`}
          >
            {e.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setAdding((a) => !a)}
          className={`${chip} border-dashed border-purple-400 text-purple-700 bg-white`}
        >
          + New
        </button>
      </div>
      {adding && (
        <div className="mt-2 flex gap-2">
          <input
            aria-label={`New ${label}`}
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button type="button" onClick={add} disabled={saving} className="px-4 rounded-lg bg-purple-700 text-white cursor-pointer disabled:opacity-50">
            Add
          </button>
        </div>
      )}
      <p role="alert" className="mt-1 text-sm text-red-700 empty:sr-only">{error}</p>
    </fieldset>
  );
}
