import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { useMyEstates } from "../contexts/MyEstatesContext";
import type { EstateSettings } from "./estateSettings";

export type SaveMessage = { kind: "ok" | "error"; text: string };

/**
 * The one save path for an Estate's settings (Settings form and the
 * Interests switch): writes the patch, then reloads "my Estates" so the app's
 * copy of the Estate (picker, header dropdown) matches.
 */
export function useSaveEstateSettings(estateId: string) {
  const { refresh } = useMyEstates();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<SaveMessage | null>(null);

  async function save(patch: Partial<EstateSettings>, done: string) {
    if (Object.keys(patch).length === 0) {
      setMessage({ kind: "ok", text: "Nothing to save." });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await updateDoc(doc(db, "estates", estateId), patch);
      setMessage({ kind: "ok", text: done });
      await refresh();
    } catch (err) {
      console.error("Could not save the settings", err);
      setMessage({ kind: "error", text: "The settings couldn't be saved. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return { save, saving, message, setMessage };
}
