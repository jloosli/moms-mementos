import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ChipPicker from "../../components/ChipPicker";
import { createItem } from "../../lib/itemAdmin";
import { itemStore } from "../../lib/itemStore";
import { resizeToJpeg } from "../../lib/photoDrafts";
import { afterSave, leaveAddItem, readSession, type StickyPicks } from "../../lib/addItemFlow";
import { useAdminData } from "./adminContext";

/** A photo picked for the Item being added, not yet uploaded. */
interface NewPhoto {
  key: string;
  blob: Blob;
  preview: string;
}

interface Draft extends StickyPicks {
  title: string;
  photos: NewPhoto[];
}

const revoke = (photos: NewPhoto[]) => photos.forEach((p) => URL.revokeObjectURL(p.preview));

/**
 * /e/:slug/admin/items/new — the photo-first Add Item flow (spec #49 section 4),
 * one Item at a time. Each Item is saved at once; the session (running list and
 * sticky Location/Category) lives in the history entry, so a refresh keeps it.
 */
export default function AddItemPage() {
  const { estate, lists } = useAdminData();
  const location = useLocation();
  const navigate = useNavigate();
  const session = readSession(location.state);
  // null: the photo step.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  // Free the previews of a draft that's left behind.
  const draftPhotos = useRef<NewPhoto[]>([]);
  draftPhotos.current = draft?.photos ?? [];
  useEffect(() => () => revoke(draftPhotos.current), []);

  function leave() {
    const where = leaveAddItem(estate.slug, location.state);
    if (where.back) navigate(-1);
    else navigate(where.to, { replace: true });
  }

  function cancel() {
    if (draft && (draft.title.trim() || draft.photos.length) && !window.confirm("Discard this Item? It hasn't been saved.")) return;
    leave();
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy("Preparing photos...");
    setError(null);
    try {
      const added = await Promise.all(
        Array.from(files).map(async (file) => {
          const blob = await resizeToJpeg(file);
          return { key: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) };
        })
      );
      setDraft((d) => (d ? { ...d, photos: [...d.photos, ...added] } : { ...session.sticky, title: "", photos: added }));
    } catch (err) {
      console.error(err);
      setError("One of those photos couldn't be read. Try a JPEG or PNG.");
    } finally {
      setBusy(null);
    }
  }

  function removePhoto(key: string) {
    setDraft((d) => {
      if (!d) return d;
      revoke(d.photos.filter((p) => p.key === key));
      return { ...d, photos: d.photos.filter((p) => p.key !== key) };
    });
  }

  async function save(next: boolean) {
    if (!draft) return;
    if (!draft.title.trim()) {
      setError("A title is required.");
      return;
    }
    setBusy("Saving...");
    setError(null);
    try {
      const created = await createItem(itemStore(estate.id), {
        title: draft.title,
        description: "",
        categoryId: draft.categoryId,
        locationId: draft.locationId,
        photos: draft.photos.map((p) => ({ blob: p.blob })),
      });
      revoke(draft.photos);
      const updated = afterSave(session, { ...created, title: draft.title.trim(), categoryId: draft.categoryId, locationId: draft.locationId });
      // Keep the session in this history entry (no new entry, so Back still
      // leaves), alongside the in-app flag that leaving reads.
      navigate(location.pathname, { replace: true, state: { ...(location.state as object | null), addItem: updated } });
      setDraft(null);
      setBusy(null);
      if (!next) leave();
    } catch (err) {
      console.error(err);
      setError("The Item couldn't be saved. Please try again.");
      setBusy(null);
    }
  }

  const pickers = (
    <>
      {/* capture: phones open the camera directly; desktops ignore it and show the file picker. */}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
      <input ref={library} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
    </>
  );

  return (
    <div className="max-w-xl">
      {pickers}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-gray-900">Add Items</h2>
        <button type="button" onClick={cancel} disabled={!!busy} className="text-sm text-purple-700 hover:underline cursor-pointer disabled:opacity-50">
          {session.added.length && !draft ? "Done" : "Cancel"}
        </button>
      </div>

      {!draft ? (
        <div className="space-y-3">
          {/* Phones: the camera first, with the library as a visible alternative. */}
          <button
            type="button"
            onClick={() => camera.current?.click()}
            disabled={!!busy}
            className="md:hidden w-full py-14 rounded-xl bg-purple-700 text-white text-lg font-semibold cursor-pointer disabled:opacity-50"
          >
            📷 Take a photo of the {session.added.length ? "next" : "first"} Item
          </button>
          <button
            type="button"
            onClick={() => library.current?.click()}
            disabled={!!busy}
            className="w-full py-3 rounded-xl border border-purple-700 text-purple-700 font-semibold cursor-pointer disabled:opacity-50 md:py-14 md:text-lg md:bg-purple-700 md:text-white"
          >
            <span className="md:hidden">Choose from library</span>
            <span className="hidden md:inline">Choose photos of the {session.added.length ? "next" : "first"} Item</span>
          </button>
          <button
            type="button"
            onClick={() => setDraft({ ...session.sticky, title: "", photos: [] })}
            disabled={!!busy}
            className="w-full text-sm text-gray-600 hover:underline cursor-pointer"
          >
            Continue without a photo
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {draft.photos.map((p, i) => (
              <div key={p.key} className="relative shrink-0">
                <img src={p.preview} alt={`Photo ${i + 1}`} className="h-28 w-28 rounded-lg object-cover" />
                <button
                  type="button"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => removePhoto(p.key)}
                  disabled={!!busy}
                  className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => camera.current?.click()}
              disabled={!!busy}
              className="md:hidden h-28 w-24 shrink-0 rounded-lg border-2 border-dashed border-purple-400 text-purple-700 text-sm cursor-pointer"
            >
              📷 + photo
            </button>
            <button
              type="button"
              onClick={() => library.current?.click()}
              disabled={!!busy}
              className="h-28 w-24 shrink-0 rounded-lg border-2 border-dashed border-purple-400 text-purple-700 text-sm cursor-pointer"
            >
              <span className="md:hidden">+ from library</span>
              <span className="hidden md:inline">+ photos</span>
            </button>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-gray-700">Title (required)</span>
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), save(true))}
              autoFocus
              disabled={!!busy}
              className="w-full px-3 py-3 border border-gray-300 rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </label>
          <ChipPicker label="Location" list="locations" entries={lists.locations} value={draft.locationId} onChange={(locationId) => setDraft((d) => d && { ...d, locationId })} estateId={estate.id} disabled={!!busy} />
          <ChipPicker label="Category" list="categories" entries={lists.categories} value={draft.categoryId} onChange={(categoryId) => setDraft((d) => d && { ...d, categoryId })} estateId={estate.id} disabled={!!busy} />

          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => save(false)} disabled={!!busy} className="py-3 rounded-xl border border-gray-300 font-semibold cursor-pointer disabled:opacity-50">
              Save &amp; done
            </button>
            <button type="button" onClick={() => save(true)} disabled={!!busy} className="py-3 rounded-xl bg-purple-700 text-white font-semibold cursor-pointer disabled:opacity-50">
              Save &amp; next
            </button>
          </div>
        </div>
      )}

      <p className="mt-3 text-sm text-gray-500 empty:hidden">{busy}</p>
      {/* Always mounted, so screen readers announce a new error. */}
      <p role="alert" className="mt-3 text-sm text-red-700 empty:sr-only">{error}</p>

      {session.added.length > 0 && (
        <section className="mt-8">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Added this session ({session.added.length})</h3>
          <ul className="bg-white border rounded-lg divide-y text-sm">
            {[...session.added].reverse().map((a) => (
              <li key={a.id} className="px-3 py-2">
                <span className="font-mono text-xs text-gray-500 mr-2">#{a.number}</span>
                {a.title}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
