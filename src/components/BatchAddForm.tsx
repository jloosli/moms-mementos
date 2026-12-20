import { useRef, useState } from "react";
import type { EstateLists } from "../lib/gallery";
import { createItems, MAX_BATCH_ITEMS } from "../lib/itemAdmin";
import { itemStore } from "../lib/itemStore";
import { resizeToJpeg } from "../lib/photoDrafts";
import {
  batchDrafts,
  canSave,
  mergeRows,
  rowsFromPhotos,
  setRow,
  setShared,
  type BatchState,
  type SharedField,
} from "../lib/batchAdd";
import Modal from "./Modal";

interface PickedPhoto {
  key: string;
  blob: Blob;
  preview: string;
}

interface BatchAddFormProps {
  estateId: string;
  lists: EstateLists;
  onClose: () => void;
}

const inputClass =
  "w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-100 disabled:text-gray-500";
const PER_ROW = "__per_row__";
const NONE = "";
const newKey = () => crypto.randomUUID();

async function prepare(files: FileList | null): Promise<PickedPhoto[]> {
  return Promise.all(
    Array.from(files ?? []).map(async (file) => {
      const blob = await resizeToJpeg(file);
      return { key: newKey(), blob, preview: URL.createObjectURL(blob) };
    })
  );
}

/**
 * Batch add (Estate Admins only): pick many photos, get one row per photo,
 * title every row, then all Items are created together, numbered in row order.
 */
export default function BatchAddForm({ estateId, lists, onClose }: BatchAddFormProps) {
  const [state, setState] = useState<BatchState<PickedPhoto>>({ rows: [], shared: {} });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pickAll = useRef<HTMLInputElement>(null);
  const pickMore = useRef<HTMLInputElement>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const categories = Object.entries(lists.categories).sort((a, b) => a[1].localeCompare(b[1]));
  const locations = Object.entries(lists.locations).sort((a, b) => a[1].localeCompare(b[1]));
  const untitled = state.rows.filter((r) => !r.title.trim()).length;

  function close() {
    for (const row of state.rows) for (const p of row.photos) URL.revokeObjectURL(p.preview);
    onClose();
  }

  async function pick(files: FileList | null, rowKey: string | null) {
    if (!files?.length) return;
    setBusy("Preparing photos...");
    setError(null);
    try {
      const photos = await prepare(files);
      setState((s) => {
        if (rowKey === null) return { ...s, rows: [...s.rows, ...rowsFromPhotos(photos, newKey)] };
        const row = s.rows.find((r) => r.key === rowKey);
        return row ? setRow(s, rowKey, { photos: [...row.photos, ...photos] }) : s;
      });
    } catch (err) {
      console.error(err);
      setError("One of those photos couldn't be read. Try a JPEG or PNG.");
    } finally {
      setBusy(null);
      if (pickAll.current) pickAll.current.value = "";
      if (pickMore.current) pickMore.current.value = "";
    }
  }

  function removeRow(key: string) {
    setState((s) => {
      const row = s.rows.find((r) => r.key === key);
      for (const p of row?.photos ?? []) URL.revokeObjectURL(p.preview);
      return { ...s, rows: s.rows.filter((r) => r.key !== key) };
    });
  }

  function removePhoto(rowKey: string, photoKey: string) {
    setState((s) => {
      const row = s.rows.find((r) => r.key === rowKey);
      if (!row) return s;
      const gone = row.photos.find((p) => p.key === photoKey);
      if (gone) URL.revokeObjectURL(gone.preview);
      return setRow(s, rowKey, { photos: row.photos.filter((p) => p.key !== photoKey) });
    });
  }

  async function save() {
    if (!canSave(state)) return;
    setBusy(`Saving ${state.rows.length} Items...`);
    setError(null);
    try {
      const drafts = batchDrafts(state).map((d) => ({ ...d, photos: d.photos.map((p) => ({ blob: p.blob })) }));
      await createItems(itemStore(estateId), drafts);
      close();
    } catch (err) {
      console.error(err);
      setError("The Items couldn't be saved. Nothing was added; please try again.");
      setBusy(null);
    }
  }

  function sharedPicker(field: SharedField, label: string, entries: [string, string][]) {
    const value = state.shared[field];
    return (
      <label className="block text-sm">
        <span className="font-medium text-gray-700">{label} for all rows</span>
        <select
          value={value === undefined ? PER_ROW : (value ?? NONE)}
          onChange={(e) => {
            const v = e.target.value;
            setState((s) => setShared(s, field, v === PER_ROW ? undefined : v || null));
          }}
          className={inputClass}
        >
          <option value={PER_ROW}>Pick per row</option>
          <option value={NONE}>Same for all: None</option>
          {entries.map(([id, name]) => (
            <option key={id} value={id}>
              Same for all: {name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <Modal labelledBy="batch-add-title" onClose={close} busy={!!busy} align="top" panelClassName="bg-white rounded-lg shadow-xl w-full max-w-5xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 id="batch-add-title" className="text-xl font-bold text-gray-900">
            Batch add
          </h2>
          <button
            type="button"
            onClick={() => pickAll.current?.click()}
            disabled={!!busy}
            className="px-3 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 cursor-pointer disabled:opacity-50"
          >
            {state.rows.length ? "+ More photos" : "Pick photos"}
          </button>
          <input ref={pickAll} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files, null)} />
          <input
            ref={pickMore}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              pick(e.target.files, addingTo);
              setAddingTo(null);
            }}
          />
        </div>

        {state.rows.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">
            Pick photos to get one row per photo. Merge rows when several photos show the same Item.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              {sharedPicker("categoryId", "Category", categories)}
              {sharedPicker("locationId", "Location", locations)}
            </div>
            <ol className="divide-y border rounded-lg">
              {state.rows.map((row, index) => (
                <li key={row.key} className="p-3 flex flex-col md:flex-row gap-3">
                  <div className="flex flex-wrap gap-2 md:w-64">
                    <span className="text-xs font-mono text-gray-500 w-6">{index + 1}.</span>
                    {row.photos.map((p) => (
                      <div key={p.key} className="relative">
                        <img src={p.preview} alt="" className="w-16 h-16 object-cover rounded" />
                        {row.photos.length > 1 && (
                          <button
                            type="button"
                            aria-label="Remove photo"
                            onClick={() => removePhoto(row.key, p.key)}
                            className="absolute -top-1 -right-1 bg-white rounded-full w-5 h-5 text-xs shadow cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      aria-label={`Title for row ${index + 1}`}
                      placeholder="Title (required)"
                      value={row.title}
                      onChange={(e) => setState((s) => setRow(s, row.key, { title: e.target.value }))}
                      className={inputClass + (row.title.trim() ? "" : " border-amber-400")}
                    />
                    <select
                      aria-label={`Category for row ${index + 1}`}
                      value={state.shared.categoryId !== undefined ? (state.shared.categoryId ?? NONE) : (row.categoryId ?? NONE)}
                      disabled={state.shared.categoryId !== undefined}
                      onChange={(e) => setState((s) => setRow(s, row.key, { categoryId: e.target.value || null }))}
                      className={inputClass}
                    >
                      <option value={NONE}>No Category</option>
                      {categories.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Location for row ${index + 1}`}
                      value={state.shared.locationId !== undefined ? (state.shared.locationId ?? NONE) : (row.locationId ?? NONE)}
                      disabled={state.shared.locationId !== undefined}
                      onChange={(e) => setState((s) => setRow(s, row.key, { locationId: e.target.value || null }))}
                      className={inputClass}
                    >
                      <option value={NONE}>No Location</option>
                      {locations.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex md:flex-col gap-2 text-xs md:w-36">
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => {
                        setAddingTo(row.key);
                        pickMore.current?.click();
                      }}
                      className="text-purple-700 hover:underline cursor-pointer text-left"
                    >
                      + Add photos
                    </button>
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => setState((s) => mergeRows(s, row.key, s.rows[index - 1].key))}
                        className="text-purple-700 hover:underline cursor-pointer text-left"
                      >
                        Merge into row {index}
                      </button>
                    )}
                    <button type="button" onClick={() => removeRow(row.key)} className="text-red-700 hover:underline cursor-pointer text-left">
                      Remove row
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}

        {/* Always mounted, so screen readers announce a new error. */}
        <p role="alert" className="mt-4 text-sm text-red-700 empty:sr-only">{error}</p>
        {state.rows.length > MAX_BATCH_ITEMS && (
          <p className="mt-4 text-sm text-red-700">Add at most {MAX_BATCH_ITEMS} Items at a time.</p>
        )}
        <div className="mt-6 flex items-center justify-end gap-3">
          {busy && <span className="text-sm text-gray-500 mr-auto">{busy}</span>}
          {!busy && untitled > 0 && (
            <span className="text-sm text-amber-700 mr-auto">
              {untitled} row{untitled === 1 ? "" : "s"} still need{untitled === 1 ? "s" : ""} a title.
            </span>
          )}
          <button type="button" onClick={close} disabled={!!busy} className="px-4 py-2 rounded-lg text-sm border cursor-pointer disabled:opacity-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!!busy || !canSave(state) || state.rows.length > MAX_BATCH_ITEMS}
            className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Save {state.rows.length || ""} Item{state.rows.length === 1 ? "" : "s"}
          </button>
        </div>
    </Modal>
  );
}
