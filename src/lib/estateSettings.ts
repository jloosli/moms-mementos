/** The Estate settings an Estate Admin can change. The slug is never one of them. */
export interface EstateSettings {
  name: string;
  welcomeNote: string;
  interestsOpen: boolean;
}

export type SettingsPatchResult =
  | { ok: true; patch: Partial<EstateSettings> }
  | { ok: false; error: string };

/**
 * Turns the Settings form into the update to write: trimmed, validated, and
 * holding only the settings that changed (the rules allow no other keys).
 */
export function settingsPatch(current: EstateSettings, form: EstateSettings): SettingsPatchResult {
  const name = form.name.trim();
  if (!name) return { ok: false, error: "The Estate needs a name." };
  const welcomeNote = form.welcomeNote.trim();
  const patch: Partial<EstateSettings> = {};
  if (name !== current.name) patch.name = name;
  if (welcomeNote !== current.welcomeNote) patch.welcomeNote = welcomeNote;
  if (form.interestsOpen !== current.interestsOpen) patch.interestsOpen = form.interestsOpen;
  return { ok: true, patch };
}
