// PROTOTYPE (throwaway): three phone-first Add Item flows, switchable via ?variant=A|B|C,
// mounted on /e/:slug/admin?proto=add. Question: "How should an Estate Admin add Items from a phone?"
// Reads the Estate's real Categories and Locations; SAVES ARE STUBBED (in memory only, lost on reload).
import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PrototypeSwitcher from "../components/PrototypeSwitcher";
import { useCurrentEstate } from "./EstateLayout";
import { useEstateItems, useEstateLists } from "../lib/estateHooks";
import { byName } from "../lib/names";
import type { EstateLists } from "../lib/gallery";

interface Draft { key: string; title: string; photos: string[]; categoryId: string | null; locationId: string | null }
type Saved = Draft & { number: number };

const btn = "rounded-xl bg-purple-700 text-white font-semibold cursor-pointer disabled:opacity-40";
const field = "w-full px-3 py-3 border border-gray-300 rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-purple-500";

function usePhotoPicker(onPicked: (urls: string[]) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden
      onChange={(e) => { onPicked(Array.from(e.target.files ?? []).map((f) => URL.createObjectURL(f))); e.target.value = ""; }} />
  );
  return { input, open: () => ref.current?.click() };
}

function Chips({ label, entries, value, onChange }: { label: string; entries: { id: string; name: string }[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">{label}</div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {entries.map((e) => (
          <button key={e.id} onClick={() => onChange(value === e.id ? null : e.id)}
            className={`shrink-0 px-3 py-2 rounded-full text-sm border cursor-pointer ${value === e.id ? "bg-purple-700 text-white border-purple-700" : "bg-white text-gray-800"}`}>
            {e.name}
          </button>
        ))}
        <button className="shrink-0 px-3 py-2 rounded-full text-sm border border-dashed text-purple-700">+ New</button>
      </div>
    </div>
  );
}

function SavedStrip({ saved, lists }: { saved: Saved[]; lists: EstateLists }) {
  if (!saved.length) return null;
  return (
    <div className="mt-6">
      <div className="text-sm font-medium text-gray-700 mb-2">Added this session ({saved.length}) <span className="text-gray-400">· stub, not really saved</span></div>
      <ul className="space-y-2">
        {[...saved].reverse().map((s) => (
          <li key={s.key} className="flex items-center gap-3 bg-white border rounded-lg p-2">
            {s.photos[0] ? <img src={s.photos[0]} className="w-12 h-12 rounded object-cover" /> : <div className="w-12 h-12 rounded bg-gray-100" />}
            <div className="min-w-0 text-sm">
              <div className="font-medium truncate">#{s.number} {s.title || <span className="text-amber-600">untitled</span>}</div>
              <div className="text-gray-500 truncate">{[s.categoryId && lists.categories[s.categoryId], s.locationId && lists.locations[s.locationId]].filter(Boolean).join(" · ") || "—"} · {s.photos.length} photo{s.photos.length === 1 ? "" : "s"}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function useStubSave(firstNumber: number) {
  const [saved, setSaved] = useState<Saved[]>([]);
  return { saved, save: (d: Draft) => setSaved((s) => [...s, { ...d, number: firstNumber + s.length }]) };
}
const blank = (loc: string | null = null, cat: string | null = null): Draft => ({ key: crypto.randomUUID(), title: "", photos: [], categoryId: cat, locationId: loc });

// ---------- A: Camera first, one Item at a time; Category/Location stick between Items ----------
function VariantA({ lists, nextNumber }: { lists: EstateLists; nextNumber: number }) {
  const { saved, save } = useStubSave(nextNumber);
  const [d, setD] = useState<Draft | null>(null);
  const [sticky, setSticky] = useState<{ cat: string | null; loc: string | null }>({ cat: null, loc: null });
  const cam = usePhotoPicker((urls) => setD((cur) => cur ? { ...cur, photos: [...cur.photos, ...urls] } : { ...blank(sticky.loc, sticky.cat), photos: urls }));
  function saveAndNext() {
    if (!d) return;
    save(d);
    setSticky({ cat: d.categoryId, loc: d.locationId });
    setD(null);
    cam.open();
  }
  return (
    <div className="p-4">
      {cam.input}
      {!d ? (
        <button onClick={cam.open} className={`${btn} w-full py-16 text-xl`}>📷 Take a photo of the next Item</button>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto">
            {d.photos.map((p) => <img key={p} src={p} className="h-32 rounded-lg object-cover" />)}
            <button onClick={cam.open} className="h-32 w-24 shrink-0 rounded-lg border-2 border-dashed text-purple-700">+ photo</button>
          </div>
          <input autoFocus placeholder="Title (required)" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className={field} />
          <Chips label="Location (sticks for the next Item)" entries={byName(lists.locations)} value={d.locationId} onChange={(v) => setD({ ...d, locationId: v })} />
          <Chips label="Category (sticks for the next Item)" entries={byName(lists.categories)} value={d.categoryId} onChange={(v) => setD({ ...d, categoryId: v })} />
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => { if (d.title.trim()) { save(d); setD(null); } }} disabled={!d.title.trim()} className="py-4 rounded-xl border font-semibold cursor-pointer disabled:opacity-40">Save &amp; done</button>
            <button onClick={saveAndNext} disabled={!d.title.trim()} className={`${btn} py-4`}>Save &amp; next 📷</button>
          </div>
        </div>
      )}
      <SavedStrip saved={saved} lists={lists} />
    </div>
  );
}

// ---------- B: Shoot now, describe later. Photos only on the phone; titles filled in afterwards ----------
function VariantB({ lists, nextNumber }: { lists: EstateLists; nextNumber: number }) {
  const { saved, save } = useStubSave(nextNumber);
  const [queue, setQueue] = useState<Draft[]>([]);
  const [mode, setMode] = useState<"shoot" | "describe">("shoot");
  const [sameItem, setSameItem] = useState(false);
  const cam = usePhotoPicker((urls) => setQueue((q) => {
    if (sameItem && q.length) return [...q.slice(0, -1), { ...q[q.length - 1], photos: [...q[q.length - 1].photos, ...urls] }];
    return [...q, ...urls.map((u) => ({ ...blank(), photos: [u] }))];
  }));
  const ready = queue.filter((q) => q.title.trim());
  return (
    <div className="p-4">
      {cam.input}
      <div className="grid grid-cols-2 bg-gray-200 rounded-xl p-1 mb-4">
        {(["shoot", "describe"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`py-2 rounded-lg text-sm font-medium cursor-pointer ${mode === m ? "bg-white shadow" : "text-gray-600"}`}>
            {m === "shoot" ? "1. Shoot" : `2. Describe (${queue.length})`}
          </button>
        ))}
      </div>
      {mode === "shoot" ? (
        <>
          <div className="flex gap-3 mb-3">
            <button onClick={() => { setSameItem(false); cam.open(); }} className={`${btn} flex-1 py-12 text-lg`}>📷 New Item</button>
            <button onClick={() => { setSameItem(true); cam.open(); }} disabled={!queue.length} className="flex-1 py-12 rounded-xl border-2 border-purple-700 text-purple-700 font-semibold cursor-pointer disabled:opacity-40">📷 Another angle of the last one</button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {queue.map((q, i) => (
              <div key={q.key} className="relative">
                <img src={q.photos[0]} className="aspect-square w-full rounded object-cover" />
                <span className="absolute bottom-0 right-0 bg-black/60 text-white text-xs px-1 rounded">{i + 1}{q.photos.length > 1 ? ` ×${q.photos.length}` : ""}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3">The queue would need to survive closing the app: that implies a draft (not-yet-visible) Item, which doesn't exist today.</p>
        </>
      ) : (
        <>
          <ul className="space-y-3">
            {queue.map((q) => (
              <li key={q.key} className="flex gap-3 bg-white border rounded-xl p-2">
                <img src={q.photos[0]} className="w-20 h-20 rounded-lg object-cover" />
                <div className="flex-1 space-y-2">
                  <input placeholder="Title" value={q.title} onChange={(e) => setQueue((all) => all.map((x) => x.key === q.key ? { ...x, title: e.target.value } : x))} className="w-full px-2 py-2 border rounded-lg text-sm" />
                  <div className="flex gap-2">
                    <select value={q.locationId ?? ""} onChange={(e) => setQueue((all) => all.map((x) => x.key === q.key ? { ...x, locationId: e.target.value || null } : x))} className="flex-1 px-2 py-1 border rounded-lg text-xs bg-white">
                      <option value="">Location</option>{byName(lists.locations).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                    <select value={q.categoryId ?? ""} onChange={(e) => setQueue((all) => all.map((x) => x.key === q.key ? { ...x, categoryId: e.target.value || null } : x))} className="flex-1 px-2 py-1 border rounded-lg text-xs bg-white">
                      <option value="">Category</option>{byName(lists.categories).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <button onClick={() => { ready.forEach(save); setQueue((all) => all.filter((x) => !x.title.trim())); }} disabled={!ready.length} className={`${btn} w-full py-4 mt-4`}>
            Publish {ready.length} titled Item{ready.length === 1 ? "" : "s"}
          </button>
        </>
      )}
      <SavedStrip saved={saved} lists={lists} />
    </div>
  );
}

// ---------- C: Room walk. Pick a Location first, then add Items into it ----------
function VariantC({ lists, nextNumber, items }: { lists: EstateLists; nextNumber: number; items: { locationId: string | null }[] }) {
  const { saved, save } = useStubSave(nextNumber);
  const [room, setRoom] = useState<string | null>(null);
  const [d, setD] = useState<Draft | null>(null);
  const cam = usePhotoPicker((urls) => setD((cur) => cur ? { ...cur, photos: [...cur.photos, ...urls] } : { ...blank(room), photos: urls }));
  if (room === null) {
    return (
      <div className="p-4">
        <h2 className="text-lg font-semibold mb-3">Which room are you in?</h2>
        <div className="grid grid-cols-2 gap-3">
          {byName(lists.locations).map((l) => {
            const n = items.filter((i) => i.locationId === l.id).length + saved.filter((s) => s.locationId === l.id).length;
            return (
              <button key={l.id} onClick={() => setRoom(l.id)} className="bg-white border rounded-xl p-4 text-left cursor-pointer hover:border-purple-400">
                <div className="font-semibold">{l.name}</div><div className="text-sm text-gray-500">{n} Items</div>
              </button>
            );
          })}
          <button className="border-2 border-dashed rounded-xl p-4 text-purple-700">+ New Location</button>
        </div>
      </div>
    );
  }
  const here = saved.filter((s) => s.locationId === room);
  return (
    <div className="p-4">
      {cam.input}
      <button onClick={() => { setRoom(null); setD(null); }} className="text-sm text-purple-700 mb-2 cursor-pointer">← Rooms</button>
      <h2 className="text-xl font-bold mb-4">{lists.locations[room]}</h2>
      <div className="grid grid-cols-3 gap-2">
        <button onClick={cam.open} className="aspect-square rounded-xl bg-purple-700 text-white text-4xl cursor-pointer">＋</button>
        {here.map((s) => <img key={s.key} src={s.photos[0]} className="aspect-square w-full rounded-xl object-cover" title={s.title} />)}
      </div>
      {d && (
        <div className="fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-2xl shadow-2xl p-4 space-y-3">
          <div className="flex gap-2 overflow-x-auto">
            {d.photos.map((p) => <img key={p} src={p} className="h-20 rounded-lg object-cover" />)}
            <button onClick={cam.open} className="h-20 w-16 shrink-0 rounded-lg border-2 border-dashed text-purple-700 text-sm">+</button>
          </div>
          <input autoFocus placeholder="Title (required)" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className={field} />
          <Chips label="Category" entries={byName(lists.categories)} value={d.categoryId} onChange={(v) => setD({ ...d, categoryId: v })} />
          <div className="grid grid-cols-2 gap-3 pb-16">
            <button onClick={() => setD(null)} className="py-3 rounded-xl border cursor-pointer">Cancel</button>
            <button onClick={() => { save(d); setD(null); }} disabled={!d.title.trim()} className={`${btn} py-3`}>Add to {lists.locations[room]}</button>
          </div>
        </div>
      )}
    </div>
  );
}

const VARIANTS = [
  { key: "A", name: "Camera first, one at a time" },
  { key: "B", name: "Shoot now, describe later" },
  { key: "C", name: "Room walk" },
];

export default function AddItemFlowPrototype() {
  const estate = useCurrentEstate();
  const lists = useEstateLists(estate.id);
  const { items } = useEstateItems(estate.id);
  const [params] = useSearchParams();
  const v = params.get("variant") ?? "A";
  const nextNumber = items.reduce((m, i) => Math.max(m, i.number), 0) + 1;
  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      <div className="bg-purple-700 text-white px-4 py-3 font-semibold">{estate.name} · Add Items</div>
      <div className="max-w-md mx-auto">
        {v === "A" && <VariantA key="A" lists={lists} nextNumber={nextNumber} />}
        {v === "B" && <VariantB key="B" lists={lists} nextNumber={nextNumber} />}
        {v === "C" && <VariantC key="C" lists={lists} nextNumber={nextNumber} items={items} />}
      </div>
      <PrototypeSwitcher variants={VARIANTS} />
    </div>
  );
}
