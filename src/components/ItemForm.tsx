import { useRef, useState } from "react";
import type { EstateLists, GalleryItem } from "../lib/gallery";
import {
  addListEntry,
  countItemInterests,
  deleteItem,
  updateItem,
  ItemDeletedError,
  ItemPhotosChangedError,
  type ListName,
  type PhotoDraft,
} from "../lib/itemAdmin";
import { itemStore } from "../lib/itemStore";
import { movePhoto, resizeToJpeg } from "../lib/photoDrafts";
import { byName, type NamesById } from "../lib/names";
import Modal from "./Modal";

interface PhotoEntry {
  key: string;
  draft: PhotoDraft;
  preview: string;
}

interface ItemFormProps {
  estateId: string;
  lists: EstateLists;
  /** The Item to edit. New Items are added in the Add Item flow (/admin/items/new). */
  item: GalleryItem;
  onClose: () => void;
}

const inputClass =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500";
const ADD_NEW = "__add_new__";

/** Edit an Item (Estate Admins only). Saved changes show to Members at once. */
export default function ItemForm({ estateId, lists, item, onClose }: ItemFormProps) {
  const store = itemStore(estateId);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const [categoryId, setCategoryId] = useState(item.categoryId ?? "");
  const [locationId, setLocationId] = useState(item.locationId ?? "");
  const [photos, setPhotos] = useState<PhotoEntry[]>(
    () => item.photos.map((p) => ({ key: p.path, draft: { photo: p }, preview: p.url }))
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  function close() {
    for (const p of photos) if ("blob" in p.draft) URL.revokeObjectURL(p.preview);
    onClose();
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy("Preparing photos...");
    setError(null);
    try {
      const added = await Promise.all(
        Array.from(files).map(async (file) => {
          const blob = await resizeToJpeg(file);
          return { key: crypto.randomUUID(), draft: { blob }, preview: URL.createObjectURL(blob) };
        })
      );
      setPhotos((current) => [...current, ...added]);
    } catch (err) {
      console.error(err);
      setError("One of those photos couldn't be read. Try a JPEG or PNG.");
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = "";
      if (cameraInput.current) cameraInput.current.value = "";
    }
  }

  function removePhoto(key: string) {
    setPhotos((current) => {
      const gone = current.find((p) => p.key === key);
      if (gone && "blob" in gone.draft) URL.revokeObjectURL(gone.preview);
      return current.filter((p) => p.key !== key);
    });
  }

  async function save() {
    if (!title.trim()) {
      setError("A title is required.");
      return;
    }
    setBusy("Saving...");
    setError(null);
    const draft = {
      title,
      description,
      categoryId: categoryId || null,
      locationId: locationId || null,
      photos: photos.map((p) => p.draft),
    };
    try {
      await updateItem(store, item.id, draft, item.photos);
      close();
    } catch (err) {
      console.error(err);
      setError(
        err instanceof ItemPhotosChangedError || err instanceof ItemDeletedError
          ? err.message
          : "The Item couldn't be saved. Please try again."
      );
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("Checking Interests...");
    setError(null);
    try {
      const count = await countItemInterests(store, item.id);
      const ok = window.confirm(
        `Delete #${item.number} "${item.title}"? It has ${count} Interest${count === 1 ? "" : "s"}. ` +
          "The Item, its Interests and its photos will be permanently deleted."
      );
      if (!ok) {
        setBusy(null);
        return;
      }
      setBusy("Deleting...");
      await deleteItem(store, item);
      close();
    } catch (err) {
      console.error(err);
      setError("The Item couldn't be deleted. Please try again.");
      setBusy(null);
    }
  }

  return (
    <Modal labelledBy="item-form-title" onClose={close} busy={!!busy} panelClassName="bg-white rounded-lg shadow-xl w-full max-w-2xl p-6">
        <h2 id="item-form-title" className="text-xl font-bold text-gray-900 mb-4">
          Edit Item #{item.number}
        </h2>

        <div className="space-y-4">
          <label className="block text-sm">
            <span className="font-medium text-gray-700">Title (required)</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} autoFocus />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-gray-700">Description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClass} />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ListPicker label="Category" list="categories" entries={lists.categories} value={categoryId} onChange={setCategoryId} estateId={estateId} />
            <ListPicker label="Location" list="locations" entries={lists.locations} value={locationId} onChange={setLocationId} estateId={estateId} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Photos (the first is the card image)</span>
              <span className="flex items-center gap-4">
                {/* Phones only: capture opens the camera directly (desktops would just show the file picker). */}
                <button
                  type="button"
                  onClick={() => cameraInput.current?.click()}
                  disabled={!!busy}
                  className="md:hidden text-sm text-purple-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  📷 Take photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={!!busy}
                  className="text-sm text-purple-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  + Add photos
                </button>
              </span>
              <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addPhotos(e.target.files)} />
              <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
            </div>
            {photos.length === 0 ? (
              <p className="text-sm text-gray-500">No photos yet.</p>
            ) : (
              <ul className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {photos.map((p, i) => (
                  <li key={p.key} className="border rounded-lg overflow-hidden">
                    <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full aspect-square object-cover" />
                    <div className="flex justify-between px-1 py-1 text-xs">
                      <button type="button" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => setPhotos((c) => movePhoto(c, i, i - 1))} className="px-1 disabled:opacity-30 cursor-pointer">◀</button>
                      <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => removePhoto(p.key)} className="px-1 text-red-700 cursor-pointer">Remove</button>
                      <button type="button" aria-label={`Move photo ${i + 1} later`} disabled={i === photos.length - 1} onClick={() => setPhotos((c) => movePhoto(c, i, i + 1))} className="px-1 disabled:opacity-30 cursor-pointer">▶</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Always mounted, so screen readers announce a new error. */}
        <p role="alert" className="mt-4 text-sm text-red-700 empty:sr-only">{error}</p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" onClick={remove} disabled={!!busy} className="px-4 py-2 rounded-lg text-sm border border-red-300 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50">
            Delete Item
          </button>
          <span className="flex-1 text-sm text-gray-500">{busy}</span>
          <button type="button" onClick={close} disabled={!!busy} className="px-4 py-2 rounded-lg text-sm border border-gray-300 hover:bg-gray-50 cursor-pointer disabled:opacity-50">
            Cancel
          </button>
          <button type="button" onClick={save} disabled={!!busy} className="px-4 py-2 rounded-lg text-sm bg-purple-700 text-white hover:bg-purple-800 cursor-pointer disabled:opacity-50">
            Save
          </button>
        </div>
    </Modal>
  );
}

/** A Category or Location picker with "+ Add new…". */
function ListPicker({
  label,
  list,
  entries,
  value,
  onChange,
  estateId,
}: {
  label: string;
  list: ListName;
  entries: NamesById;
  value: string;
  onChange: (id: string) => void;
  estateId: string;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sorted = byName(entries);

  async function add() {
    setError(null);
    try {
      const id = await addListEntry(itemStore(estateId), list, name);
      onChange(id);
      setAdding(false);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add it.");
    }
  }

  return (
    <div className="text-sm">
      <label className="block">
        <span className="font-medium text-gray-700">{label}</span>
        <select
          value={adding ? ADD_NEW : value}
          onChange={(e) => {
            if (e.target.value === ADD_NEW) setAdding(true);
            else {
              setAdding(false);
              onChange(e.target.value);
            }
          }}
          className={inputClass + " bg-white"}
        >
          <option value="">None</option>
          {sorted.map(({ id, name: n }) => (
            <option key={id} value={id}>
              {n}
            </option>
          ))}
          <option value={ADD_NEW}>+ Add new…</option>
        </select>
      </label>
      {adding && (
        <div className="mt-2 flex gap-2">
          <input
            aria-label={`New ${label}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
            className={inputClass}
          />
          <button type="button" onClick={add} className="px-3 rounded-lg bg-purple-700 text-white cursor-pointer">
            Add
          </button>
        </div>
      )}
      <p role="alert" className="mt-1 text-red-700 empty:sr-only">{error}</p>
    </div>
  );
}
