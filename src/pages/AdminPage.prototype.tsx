// PROTOTYPE (throwaway): four navigation forms for the Estate Admin area, switchable via ?variant=A|B|C|D,
// on the existing /e/:slug/admin route. The area shown comes from ?area=items|members|distribution|settings,
// standing in for a real per-area URL. Question: "What navigation form should the Estate Admin area use?"
// Grouping per the resolution of "How should the Estate Admin area be grouped into areas?".
// Note: the Interests open/closed switch still renders inside Settings (EstateSettingsForm); in the decided
// grouping it moves to Distribution. Distribution shows a read-only status line standing in for it.
import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import ItemForm from "../components/ItemForm";
import BatchAddForm from "../components/BatchAddForm";
import ListsManager from "../components/ListsManager";
import EstateSettingsForm from "../components/EstateSettingsForm";
import MembersArea from "../components/MembersArea";
import DistributionArea from "../components/DistributionArea";
import PrototypeSwitcher from "../components/PrototypeSwitcher";
import { useCurrentEstate } from "./EstateLayout";
import { useEstateInterests, useEstateItems, useEstateLists, useFamilyGroups } from "../lib/estateHooks";
import { useMembersAndInvites } from "../lib/memberHooks";
import { matchesSearch, type GalleryItem } from "../lib/gallery";
import { groupInterestsByItem } from "../lib/adminInterests";

type AreaKey = "items" | "members" | "distribution" | "settings";
const AREAS: { key: AreaKey; label: string; icon: string; blurb: string }[] = [
  { key: "items", label: "Items", icon: "🏺", blurb: "Add, edit and find Items" },
  { key: "members", label: "Members", icon: "👪", blurb: "Invites, Members and Family Groups" },
  { key: "distribution", label: "Distribution", icon: "🎁", blurb: "Interest, Recipients and export" },
  { key: "settings", label: "Settings", icon: "⚙️", blurb: "Name, welcome note, Categories and Locations" },
];

function useArea(): [AreaKey | null, (a: AreaKey | null) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("area");
  const area = AREAS.some((a) => a.key === raw) ? (raw as AreaKey) : null;
  return [
    area,
    (a) => {
      const p = new URLSearchParams(params);
      if (a) p.set("area", a);
      else p.delete("area");
      setParams(p);
    },
  ];
}

/** All the admin data, fetched once above the variants. */
function useAdminData() {
  const estate = useCurrentEstate();
  const { items, loading: itemsLoading } = useEstateItems(estate.id);
  const lists = useEstateLists(estate.id);
  const interests = useEstateInterests(estate.id);
  const groups = useFamilyGroups(estate.id);
  const { members, invites } = useMembersAndInvites(estate.id);
  const allInterests = useMemo(() => interests ?? [], [interests]);
  const interestsByItem = useMemo(() => groupInterestsByItem(allInterests), [allInterests]);
  return {
    estate, items, lists, groups, allInterests, interestsByItem,
    loading: itemsLoading || interests === null,
    memberCount: members?.length ?? 0,
    inviteCount: invites?.length ?? 0,
  };
}
type AdminData = ReturnType<typeof useAdminData>;

function summary(d: AdminData, key: AreaKey): string {
  switch (key) {
    case "items": return `${d.items.length} Items`;
    case "members": return `${d.memberCount} Members · ${d.inviteCount} pending`;
    case "distribution": return `${d.allInterests.length} Interests · ${d.estate.interestsOpen ? "open" : "closed"}`;
    case "settings": return `${Object.keys(d.lists.categories).length} Categories · ${Object.keys(d.lists.locations).length} Locations`;
  }
}

// ---------- The four areas (same content in every variant) ----------

function ItemsArea({ d, onAdd, onBatch, onEdit }: { d: AdminData; onAdd: () => void; onBatch: () => void; onEdit: (i: GalleryItem) => void }) {
  const [filterCategory, setFilterCategory] = useState("");
  const [q, setQ] = useState("");
  const cats = Object.entries(d.lists.categories).sort((a, b) => a[1].localeCompare(b[1]));
  const rows = d.items
    .filter((i) => (!filterCategory || i.categoryId === filterCategory) && matchesSearch(i, q))
    .sort((a, b) => a.number - b.number);
  return (
    <div>
      <div className="flex flex-wrap gap-3 mb-4 items-center">
        <input placeholder="Search by title or Item number..." value={q} onChange={(e) => setQ(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm flex-1 min-w-[200px]" />
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white">
          <option value="">All Categories</option>
          {cats.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button onClick={onAdd} className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm cursor-pointer">Add Item</button>
        <button onClick={onBatch} className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm cursor-pointer">Batch add</button>
      </div>
      {d.loading ? <div className="text-center py-12 text-gray-500">Loading...</div> : (
        <div className="bg-white rounded-lg border overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b"><tr>
              <th className="px-4 py-3 font-medium text-gray-700">Item number</th>
              <th className="px-4 py-3 font-medium text-gray-700">Item</th>
              <th className="px-4 py-3 font-medium text-gray-700">Category</th>
              <th className="px-4 py-3 font-medium text-gray-700">Location</th>
              <th className="px-4 py-3 font-medium text-gray-700 text-center">Interest</th>
              <th className="px-4 py-3"><span className="sr-only">Edit</span></th>
            </tr></thead>
            <tbody className="divide-y">
              {rows.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">{item.number}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{item.title}</td>
                  <td className="px-4 py-3 text-gray-600">{(item.categoryId && d.lists.categories[item.categoryId]) || ""}</td>
                  <td className="px-4 py-3 text-gray-600">{(item.locationId && d.lists.locations[item.locationId]) || ""}</td>
                  <td className="px-4 py-3 text-center">{d.interestsByItem.get(item.id)?.length ?? 0}</td>
                  <td className="px-4 py-3 text-right"><button onClick={() => onEdit(item)} className="text-purple-700 hover:underline cursor-pointer">Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DistributionPane({ d }: { d: AdminData }) {
  const uniqueUsers = new Set(d.allInterests.map((i) => i.uid)).size;
  return (
    <div>
      <div className="mb-4 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-900">
        [Interests open/closed switch goes here] Interests are currently <b>{d.estate.interestsOpen ? "open" : "closed"}</b>.
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {[[d.allInterests.length, "Total Interests"], [d.interestsByItem.size, "Items with Interest"], [uniqueUsers, "Active Users"]].map(([n, l]) => (
          <div key={l} className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-purple-700">{n}</div>
            <div className="text-sm text-gray-500">{l}</div>
          </div>
        ))}
      </div>
      {!d.loading && <DistributionArea estate={d.estate} items={d.items} lists={d.lists} interests={d.allInterests} groups={d.groups} />}
    </div>
  );
}

function SettingsPane({ d }: { d: AdminData }) {
  return (
    <div>
      <EstateSettingsForm estate={d.estate} />
      <h3 className="text-xl font-bold text-gray-900 mt-10 mb-4">Categories &amp; Locations</h3>
      <ListsManager estateId={d.estate.id} lists={d.lists} items={d.items} />
    </div>
  );
}

type Handlers = { onAdd: () => void; onBatch: () => void; onEdit: (i: GalleryItem) => void };
function AreaContent({ area, d, h }: { area: AreaKey; d: AdminData; h: Handlers }) {
  switch (area) {
    case "items": return <ItemsArea d={d} {...h} />;
    case "members": return <MembersArea estate={d.estate} />;
    case "distribution": return <DistributionPane d={d} />;
    case "settings": return <SettingsPane d={d} />;
  }
}

// ---------- Variant A: tabs under the header ----------
function VariantA({ d, h }: { d: AdminData; h: Handlers }) {
  const [a, setA] = useArea();
  const area = a ?? "items";
  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <Header estate={d.estate} />
      <div className="bg-white border-b sticky top-0 z-10">
        <nav className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {AREAS.map((x) => (
            <button key={x.key} onClick={() => setA(x.key)}
              className={`px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap cursor-pointer ${area === x.key ? "border-purple-700 text-purple-700" : "border-transparent text-gray-600 hover:text-gray-900"}`}>
              {x.label}
            </button>
          ))}
        </nav>
      </div>
      <main className="max-w-7xl mx-auto px-4 py-6"><AreaContent area={area} d={d} h={h} /></main>
    </div>
  );
}

// ---------- Variant B: left sidebar with live counts (pills on phones) ----------
function VariantB({ d, h }: { d: AdminData; h: Handlers }) {
  const [a, setA] = useArea();
  const area = a ?? "items";
  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <Header estate={d.estate} />
      <div className="max-w-7xl mx-auto px-4 py-6 md:flex md:gap-6">
        <aside className="md:w-60 md:shrink-0 mb-4 md:mb-0">
          <div className="hidden md:block text-xs uppercase tracking-wide text-gray-500 mb-2">{d.estate.name} admin</div>
          <nav className="flex md:flex-col gap-2 overflow-x-auto md:sticky md:top-4">
            {AREAS.map((x) => (
              <button key={x.key} onClick={() => setA(x.key)}
                className={`text-left rounded-lg px-3 py-2 whitespace-nowrap cursor-pointer ${area === x.key ? "bg-purple-700 text-white" : "bg-white border text-gray-800 hover:bg-purple-50"}`}>
                <div className="text-sm font-medium">{x.icon} {x.label}</div>
                <div className={`hidden md:block text-xs ${area === x.key ? "text-purple-100" : "text-gray-500"}`}>{summary(d, x.key)}</div>
              </button>
            ))}
          </nav>
        </aside>
        <main className="flex-1 min-w-0"><AreaContent area={area} d={d} h={h} /></main>
      </div>
    </div>
  );
}

// ---------- Variant C: hub of cards, each area its own page with a breadcrumb ----------
function VariantC({ d, h }: { d: AdminData; h: Handlers }) {
  const [area, setA] = useArea();
  const [params] = useSearchParams();
  const hubLink = `?${new URLSearchParams([...params].filter(([k]) => k !== "area")).toString()}`;
  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <Header estate={d.estate} />
      <main className="max-w-7xl mx-auto px-4 py-6">
        {area === null ? (
          <>
            <h2 className="text-2xl font-bold text-gray-900 mb-6">{d.estate.name}: Admin</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {AREAS.map((x) => (
                <div key={x.key} onClick={() => setA(x.key)} className="cursor-pointer bg-white rounded-xl border p-6 hover:shadow-md hover:border-purple-300 transition">
                  <div className="text-3xl mb-2">{x.icon}</div>
                  <div className="text-lg font-semibold text-gray-900">{x.label}</div>
                  <div className="text-sm text-gray-500 mb-3">{x.blurb}</div>
                  <div className="text-sm font-medium text-purple-700">{summary(d, x.key)}</div>
                  {x.key === "items" && (
                    <button onClick={(e) => { e.stopPropagation(); h.onAdd(); }} className="mt-4 px-4 py-2 bg-purple-700 text-white rounded-lg text-sm cursor-pointer">+ Add Item</button>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="text-sm text-gray-500 mb-4">
              <Link to={hubLink} className="text-purple-700 hover:underline">Admin</Link> / <span className="text-gray-900 font-medium">{AREAS.find((x) => x.key === area)!.label}</span>
            </div>
            <AreaContent area={area} d={d} h={h} />
          </>
        )}
      </main>
    </div>
  );
}

// ---------- Variant D: app-style bottom tab bar + floating Add Item (phone-first) ----------
function VariantD({ d, h }: { d: AdminData; h: Handlers }) {
  const [a, setA] = useArea();
  const area = a ?? "items";
  return (
    <div className="min-h-screen bg-gray-50 pb-40">
      <Header estate={d.estate} />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">{AREAS.find((x) => x.key === area)!.label}</h2>
        <AreaContent area={area} d={d} h={h} />
      </main>
      <button onClick={h.onAdd} className="fixed right-5 bottom-20 z-20 h-14 w-14 rounded-full bg-purple-700 text-white text-3xl shadow-lg cursor-pointer" aria-label="Add Item">+</button>
      <nav className="fixed bottom-0 inset-x-0 z-20 bg-white border-t grid grid-cols-4">
        {AREAS.map((x) => (
          <button key={x.key} onClick={() => setA(x.key)} className={`py-2 flex flex-col items-center text-xs cursor-pointer ${area === x.key ? "text-purple-700 font-semibold" : "text-gray-500"}`}>
            <span className="text-xl">{x.icon}</span>{x.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

const VARIANTS = [
  { key: "A", name: "Tabs", C: VariantA },
  { key: "B", name: "Sidebar", C: VariantB },
  { key: "C", name: "Hub of cards", C: VariantC },
  { key: "D", name: "Bottom tab bar", C: VariantD },
];

export default function AdminPrototype() {
  const d = useAdminData();
  const [params] = useSearchParams();
  const v = VARIANTS.find((x) => x.key === params.get("variant")) ?? VARIANTS[0];
  const [editing, setEditing] = useState<GalleryItem | "new" | null>(null);
  const [batchAdding, setBatchAdding] = useState(false);
  const h: Handlers = { onAdd: () => setEditing("new"), onBatch: () => setBatchAdding(true), onEdit: setEditing };
  const Variant: (p: { d: AdminData; h: Handlers }) => ReactNode = v.C;
  return (
    <>
      <Variant d={d} h={h} />
      {editing && <ItemForm estateId={d.estate.id} lists={d.lists} item={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {batchAdding && <BatchAddForm estateId={d.estate.id} lists={d.lists} onClose={() => setBatchAdding(false)} />}
      <PrototypeSwitcher variants={VARIANTS.map(({ key, name }) => ({ key, name }))} bottomClass={v.key === "D" ? "bottom-36" : "bottom-4"} />
    </>
  );
}
