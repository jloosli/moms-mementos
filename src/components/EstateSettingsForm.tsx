import { useState, type FormEvent } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useMyEstates } from "../contexts/MyEstatesContext";
import { settingsPatch, type EstateSettings } from "../lib/estateSettings";
import type { MyEstate } from "../lib/estates";

const inputClass =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500";

/** Settings on the Estate admin page: name, welcome note, and the Interests switch. */
export default function EstateSettingsForm({ estate }: { estate: MyEstate }) {
  const { refresh } = useMyEstates();
  const current: EstateSettings = {
    name: estate.name,
    welcomeNote: estate.welcomeNote,
    interestsOpen: estate.interestsOpen,
  };
  const [form, setForm] = useState({ name: estate.name, welcomeNote: estate.welcomeNote });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function save(patch: Partial<EstateSettings>, done: string) {
    if (Object.keys(patch).length === 0) {
      setMessage({ kind: "ok", text: "Nothing to save." });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await updateDoc(doc(db, "estates", estate.id), patch);
      setMessage({ kind: "ok", text: done });
      // The picker and header dropdown list Estates by name.
      if (patch.name !== undefined) await refresh();
    } catch (err) {
      console.error("Could not save the settings", err);
      setMessage({ kind: "error", text: "The settings couldn't be saved. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = settingsPatch(current, { ...form, interestsOpen: estate.interestsOpen });
    if (!result.ok) {
      setMessage({ kind: "error", text: result.error });
      return;
    }
    save(result.patch, "Settings saved.");
  }

  function toggleInterests() {
    const open = !estate.interestsOpen;
    save({ interestsOpen: open }, open ? "Interests are open." : "Interests are closed.");
  }

  return (
    <section className="bg-white rounded-lg border p-4 mb-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-3">Settings</h3>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 p-3 rounded-lg bg-gray-50 border">
        <div>
          <div className="text-sm font-medium text-gray-900">
            Interests are {estate.interestsOpen ? "open" : "closed"}
          </div>
          <div className="text-xs text-gray-500">
            {estate.interestsOpen
              ? "Members can add and remove Interests."
              : "Members can't add or remove Interests. You can still edit Items."}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={estate.interestsOpen}
          onClick={toggleInterests}
          disabled={saving}
          className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer disabled:opacity-60 ${
            estate.interestsOpen
              ? "bg-amber-600 text-white hover:bg-amber-700"
              : "bg-green-700 text-white hover:bg-green-800"
          }`}
        >
          {estate.interestsOpen ? "Close Interests" : "Open Interests"}
        </button>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-1">Name</span>
          <input
            type="text"
            required
            maxLength={200}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className={inputClass}
          />
          <span className="block text-xs text-gray-500 mt-1">
            Link: /e/{estate.slug}/ (the link can't be changed here)
          </span>
        </label>
        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-1">Welcome note (optional)</span>
          <textarea
            rows={3}
            maxLength={5000}
            value={form.welcomeNote}
            onChange={(e) => setForm((f) => ({ ...f, welcomeNote: e.target.value }))}
            className={inputClass}
            placeholder="Shown at the top of the gallery"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 cursor-pointer disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          {message && (
            <span className={`text-sm ${message.kind === "error" ? "text-red-700" : "text-green-700"}`}>
              {message.text}
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
