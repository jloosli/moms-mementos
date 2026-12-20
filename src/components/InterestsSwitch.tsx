import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import type { MyEstate } from "../lib/estates";

/** The Estate's Interests open/closed switch, with a notice of what it means now. */
export default function InterestsSwitch({ estate }: { estate: MyEstate }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setSaving(true);
    setError(null);
    try {
      await updateDoc(doc(db, "estates", estate.id), { interestsOpen: !estate.interestsOpen });
    } catch (err) {
      console.error("Could not switch Interests", err);
      setError("Interests couldn't be switched. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 rounded-lg border ${
        estate.interestsOpen ? "bg-amber-50 border-amber-200" : "bg-white"
      }`}
    >
      <div>
        <div className="text-sm font-medium text-gray-900">Interests are {estate.interestsOpen ? "open" : "closed"}</div>
        <div className="text-xs text-gray-600">
          {estate.interestsOpen
            ? "Members can still add or remove Interests. You can record Distribution anyway."
            : "Members can't add or remove Interests. You can still edit Items."}
        </div>
        {error && <div className="text-xs text-red-700 mt-1">{error}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={estate.interestsOpen}
        onClick={toggle}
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
  );
}
