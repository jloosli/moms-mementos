// PROTOTYPE (throwaway, never merged): how the two wide areas, the Item table and
// Distribution, stay *usable* on a phone. Four variants on the real admin data, inside a
// phone-sized frame with a mock bottom tab bar. Recipient ticks are in-memory stubs: nothing
// is written. Open /e/:slug/admin?proto=wide&variant=A..D, flip with the black pill or ← →.
// For: How should the Item table and Distribution stay usable on a phone? (#47)
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PrototypeSwitcher from "../components/PrototypeSwitcher";
import { useCurrentEstate } from "./EstateLayout";
import { useEstateInterests, useEstateItems, useEstateLists, useFamilyGroups } from "../lib/estateHooks";
import { useMembersAndInvites } from "../lib/memberHooks";
import { groupInterestsByItem, type InterestRecord } from "../lib/adminInterests";
import { distributionRows, NO_FAMILY_GROUP, STATUS_LABEL, type DistributionRow } from "../lib/distributionTable";
import { isRecipient, toggleRecipient, NOT_GIVEN, UNDECIDED, type Distribution } from "../lib/distribution";
import { byName } from "../lib/names";
import type { EstateLists, GalleryItem } from "../lib/gallery";

const VARIANTS = [
  { key: "A", name: "Scroll sideways, first column pinned" },
  { key: "B", name: "Every row becomes a card" },
  { key: "C", name: "Compact list, tap for a detail sheet" },
  { key: "D", name: "One Family Group at a time" },
];

type Group = { id: string; name: string };
type Shared = {
  items: GalleryItem[];
  lists: EstateLists;
  counts: Map<string, number>;
  rows: DistributionRow[];
  groups: Group[];
  dist: (row: DistributionRow) => Distribution;
  setDist: (id: string, d: Distribution) => void;
};

const names = (xs: InterestRecord[] | undefined) => (xs ?? []).map((i) => i.displayName || i.email);
const label = (d: Distribution, groups: Group[]) =>
  d.status === "given"
    ? (d.recipientFamilyGroupIds.length > 1 ? "Shared: " : "Given: ") +
      d.recipientFamilyGroupIds.map((id) => groups.find((g) => g.id === id)?.name ?? "?").join(", ")
    : STATUS_LABEL[d.status];
const cat = (l: EstateLists, i: GalleryItem) => (i.categoryId && l.categories[i.categoryId]) || "";
const loc = (l: EstateLists, i: GalleryItem) => (i.locationId && l.locations[i.locationId]) || "";

export default function WideAreasPrototype() {
  const estate = useCurrentEstate();
  const { items } = useEstateItems(estate.id);
  const lists = useEstateLists(estate.id);
  const interests = useEstateInterests(estate.id);
  const groupsById = useFamilyGroups(estate.id);
  const { members } = useMembersAndInvites(estate.id);
  const [params, setParams] = useSearchParams();
  const variant = params.get("variant") ?? "A";
  const area = params.get("area") === "items" ? "items" : "distribution";
  const [overrides, setOverrides] = useState<Record<string, Distribution>>({});

  const all = useMemo(() => interests ?? [], [interests]);
  const counts = useMemo(() => new Map([...groupInterestsByItem(all)].map(([k, v]) => [k, v.length])), [all]);
  const memberGroups = useMemo(() => new Map(members.map((m) => [m.uid, m.familyGroupId ?? null])), [members]);
  const rows = useMemo(() => distributionRows(items, all, memberGroups, groupsById), [items, all, memberGroups, groupsById]);
  const groups = useMemo(() => byName(groupsById), [groupsById]);
  const shared: Shared = {
    items: [...items].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.number - b.number),
    lists, counts, rows, groups,
    dist: (row) => overrides[row.item.id] ?? row.item.distribution,
    setDist: (id, d) => setOverrides((o) => ({ ...o, [id]: d })),
  };
  const setArea = (a: string) => { const p = new URLSearchParams(params); p.set("area", a); setParams(p, { replace: true }); };

  const V = { A: VariantA, B: VariantB, C: VariantC, D: VariantD }[variant] ?? VariantA;
  return (
    <div className="min-h-screen bg-gray-200 py-6">
      <p className="text-center text-xs text-gray-600 mb-2">PROTOTYPE · 390px phone frame · Recipient ticks are not saved</p>
      <div className="relative mx-auto w-[390px] h-[780px] bg-gray-50 rounded-[2rem] border-8 border-gray-900 overflow-hidden flex flex-col">
        <header className="px-4 py-3 bg-white border-b font-semibold text-gray-900">{area === "items" ? "Items" : "Distribution"}</header>
        <div className="flex-1 overflow-y-auto">
          <V area={area} s={shared} />
        </div>
        <nav className="grid grid-cols-4 border-t bg-white text-xs text-center">
          {["Items", "Members", "Distribution", "Settings"].map((t) => {
            const key = t.toLowerCase();
            const on = key === area;
            const live = key === "items" || key === "distribution";
            return (
              <button key={t} disabled={!live} onClick={() => setArea(key)} className={"py-3 " + (on ? "text-purple-700 font-semibold" : live ? "text-gray-600 cursor-pointer" : "text-gray-300")}>
                {t}
              </button>
            );
          })}
        </nav>
      </div>
      <PrototypeSwitcher variants={VARIANTS} />
    </div>
  );
}

const Badge = ({ n }: { n: number }) => (
  <span className={"inline-block px-2 py-0.5 rounded-full text-xs font-medium " + (n ? "bg-purple-100 text-purple-800" : "bg-gray-100 text-gray-500")}>{n}</span>
);

function StatusButtons({ row, s }: { row: DistributionRow; s: Shared }) {
  const d = s.dist(row);
  return (
    <div className="flex gap-3 text-xs">
      {d.status !== "notGiven" && <button onClick={() => s.setDist(row.item.id, NOT_GIVEN)} className="text-purple-700 underline cursor-pointer">Not given</button>}
      {d.status !== "undecided" && <button onClick={() => s.setDist(row.item.id, UNDECIDED)} className="text-purple-700 underline cursor-pointer">Undecided</button>}
    </div>
  );
}

// A: today's tables, unchanged, but the Item column is pinned while the rest scrolls sideways.
function VariantA({ area, s }: { area: string; s: Shared }) {
  const sticky = "sticky left-0 z-10 bg-white border-r min-w-[9rem]";
  if (area === "items")
    return (
      <div className="relative overflow-x-auto bg-white">
        <table className="text-sm text-left whitespace-nowrap">
          <thead className="bg-gray-50 border-b"><tr>
            <th className={sticky + " px-3 py-2 bg-gray-50"}>Item</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Location</th><th className="px-3 py-2">Interests</th><th className="px-3 py-2" />
          </tr></thead>
          <tbody className="divide-y">
            {s.items.map((i) => (
              <tr key={i.id}>
                <td className={sticky + " px-3 py-2 whitespace-normal"}><span className="text-gray-400 mr-1">#{i.number}</span>{i.title}</td>
                <td className="px-3 py-2 text-gray-600">{cat(s.lists, i)}</td>
                <td className="px-3 py-2 text-gray-600">{loc(s.lists, i)}</td>
                <td className="px-3 py-2 text-center"><Badge n={s.counts.get(i.id) ?? 0} /></td>
                <td className="px-3 py-2 text-purple-700">Edit</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return (
    <div className="relative overflow-x-auto bg-white">
      <table className="text-sm text-left">
        <thead className="bg-gray-50 border-b"><tr>
          <th className={sticky + " px-3 py-2 bg-gray-50"}>Item</th>
          {s.groups.map((g) => <th key={g.id} className="px-3 py-2 min-w-[9rem]">{g.name}</th>)}
          <th className="px-3 py-2 min-w-[8rem]">No Family Group</th><th className="px-3 py-2 min-w-[9rem]">Status</th>
        </tr></thead>
        <tbody className="divide-y">
          {s.rows.map((row) => {
            const d = s.dist(row);
            return (
              <tr key={row.item.id} className="align-top">
                <td className={sticky + " px-3 py-2"}><span className="text-gray-400 mr-1">#{row.item.number}</span>{row.item.title}<div className="text-xs text-gray-500">{row.interestCount} Interests</div></td>
                {s.groups.map((g) => {
                  const on = isRecipient(d, g.id);
                  return (
                    <td key={g.id} className={"px-3 py-2 " + (on ? "bg-emerald-50" : "")}>
                      <label className="flex gap-1.5 text-xs items-center"><input type="checkbox" checked={on} onChange={(e) => s.setDist(row.item.id, toggleRecipient(d, g.id, e.target.checked))} />Recipient</label>
                      <div className="text-gray-600 text-xs">{names(row.interestedByGroup.get(g.id)).join(", ")}</div>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-xs text-gray-600">{names(row.interestedByGroup.get(NO_FAMILY_GROUP)).join(", ")}</td>
                <td className="px-3 py-2"><div className="text-gray-800 mb-1">{label(d, s.groups)}</div><StatusButtons row={row} s={s} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// B: no tables at all on a phone. Each row is a stacked card with everything visible.
function VariantB({ area, s }: { area: string; s: Shared }) {
  if (area === "items")
    return (
      <ul className="p-3 space-y-2">
        {s.items.map((i) => (
          <li key={i.id} className="bg-white rounded-lg border p-3 flex gap-3">
            {i.photos[0] ? <img src={i.photos[0].url} alt="" className="w-14 h-14 rounded object-cover" /> : <div className="w-14 h-14 rounded bg-gray-100" />}
            <div className="flex-1 min-w-0">
              <div className="font-medium text-gray-900"><span className="text-gray-400 mr-1">#{i.number}</span>{i.title}</div>
              <div className="text-xs text-gray-500">{[cat(s.lists, i), loc(s.lists, i)].filter(Boolean).join(" · ")}</div>
              <div className="mt-1 flex justify-between items-center"><span className="text-xs text-gray-600"><Badge n={s.counts.get(i.id) ?? 0} /> Interests</span><span className="text-sm text-purple-700">Edit</span></div>
            </div>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="p-3 space-y-3">
      {s.rows.map((row) => {
        const d = s.dist(row);
        const none = names(row.interestedByGroup.get(NO_FAMILY_GROUP));
        return (
          <li key={row.item.id} className="bg-white rounded-lg border">
            <div className="px-3 pt-3 flex justify-between gap-2">
              <div className="font-medium text-gray-900"><span className="text-gray-400 mr-1">#{row.item.number}</span>{row.item.title}</div>
              <span className="text-xs text-gray-700 shrink-0">{label(d, s.groups)}</span>
            </div>
            <ul className="divide-y mt-2">
              {s.groups.map((g) => {
                const on = isRecipient(d, g.id);
                const who = names(row.interestedByGroup.get(g.id));
                return (
                  <li key={g.id} className={"px-3 py-2 flex items-start gap-3 " + (on ? "bg-emerald-50" : "")}>
                    <input type="checkbox" className="mt-1 w-5 h-5" checked={on} onChange={(e) => s.setDist(row.item.id, toggleRecipient(d, g.id, e.target.checked))} aria-label={"Give to " + g.name} />
                    <div className="text-sm"><div className="font-medium">{g.name}</div><div className="text-xs text-gray-500">{who.length ? who.join(", ") : "No Interest"}</div></div>
                  </li>
                );
              })}
            </ul>
            {none.length > 0 && <div className="px-3 py-2 text-xs text-gray-500 border-t">No Family Group: {none.join(", ")}</div>}
            <div className="px-3 py-2 border-t"><StatusButtons row={row} s={s} /></div>
          </li>
        );
      })}
    </ul>
  );
}

// C: a dense one-line list; tapping a row opens a bottom sheet with the full detail and the controls.
function VariantC({ area, s }: { area: string; s: Shared }) {
  const [open, setOpen] = useState<string | null>(null);
  if (area === "items")
    return (
      <ul className="bg-white divide-y">
        {s.items.map((i) => (
          <li key={i.id} className="px-3 py-2.5 flex items-center gap-2 text-sm">
            <span className="text-gray-400 w-10">#{i.number}</span><span className="flex-1 truncate">{i.title}</span><Badge n={s.counts.get(i.id) ?? 0} /><span className="text-gray-400">›</span>
          </li>
        ))}
        <li className="px-3 py-2 text-xs text-gray-400">Tap a row → today's edit form (Category, Location live there).</li>
      </ul>
    );
  const row = s.rows.find((r) => r.item.id === open);
  return (
    <>
      <ul className="bg-white divide-y">
        {s.rows.map((r) => {
          const d = s.dist(r);
          return (
            <li key={r.item.id}>
              <button onClick={() => setOpen(r.item.id)} className="w-full px-3 py-2.5 flex items-center gap-2 text-sm text-left cursor-pointer">
                <span className="text-gray-400 w-10">#{r.item.number}</span><span className="flex-1 truncate">{r.item.title}</span>
                <span className={"text-xs px-2 py-0.5 rounded-full " + (d.status === "given" ? "bg-emerald-100 text-emerald-800" : d.status === "notGiven" ? "bg-gray-200 text-gray-600" : "bg-amber-100 text-amber-800")}>{d.status === "given" ? label(d, s.groups).replace(/^\w+: /, "") : STATUS_LABEL[d.status]}</span>
                <span className="text-gray-400">›</span>
              </button>
            </li>
          );
        })}
      </ul>
      {row && (
        <div className="absolute inset-0 bg-black/40 flex items-end z-20" onClick={() => setOpen(null)}>
          <div className="bg-white w-full rounded-t-2xl p-4 max-h-[80%] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between mb-3"><div className="font-semibold"><span className="text-gray-400 mr-1">#{row.item.number}</span>{row.item.title}</div><button onClick={() => setOpen(null)} className="text-gray-500 cursor-pointer">Done</button></div>
            <div className="text-xs text-gray-500 mb-2">{row.interestCount} Interests · {label(s.dist(row), s.groups)}</div>
            {s.groups.map((g) => {
              const d = s.dist(row);
              const on = isRecipient(d, g.id);
              const who = names(row.interestedByGroup.get(g.id));
              return (
                <label key={g.id} className={"flex gap-3 items-start p-2 rounded-lg mb-1 " + (on ? "bg-emerald-50" : "")}>
                  <input type="checkbox" className="mt-1 w-5 h-5" checked={on} onChange={(e) => s.setDist(row.item.id, toggleRecipient(d, g.id, e.target.checked))} />
                  <span className="text-sm"><span className="font-medium">{g.name}</span><br /><span className="text-xs text-gray-500">{who.length ? who.join(", ") : "No Interest"}</span></span>
                </label>
              );
            })}
            {names(row.interestedByGroup.get(NO_FAMILY_GROUP)).length > 0 && <div className="text-xs text-gray-500 p-2">No Family Group: {names(row.interestedByGroup.get(NO_FAMILY_GROUP)).join(", ")}</div>}
            <div className="p-2"><StatusButtons row={row} s={s} /></div>
          </div>
        </div>
      )}
    </>
  );
}

// D: Distribution pivots to one Family Group at a time (chips across the top): the Items that
// group wants, with a big Give toggle. Items nobody wants, or only No Family Group wants, get their
// own chip. The Item table here is a two-line list with Category/Location as a subtitle.
function VariantD({ area, s }: { area: string; s: Shared }) {
  const [gid, setGid] = useState<string>(s.groups[0]?.id ?? NO_FAMILY_GROUP);
  if (area === "items")
    return (
      <ul className="bg-white divide-y">
        {s.items.map((i) => (
          <li key={i.id} className="px-3 py-2 flex items-center gap-2">
            <div className="flex-1 min-w-0"><div className="text-sm truncate"><span className="text-gray-400 mr-1">#{i.number}</span>{i.title}</div><div className="text-xs text-gray-500 truncate">{[cat(s.lists, i), loc(s.lists, i)].filter(Boolean).join(" · ")}</div></div>
            <Badge n={s.counts.get(i.id) ?? 0} /><span className="text-sm text-purple-700">Edit</span>
          </li>
        ))}
      </ul>
    );
  const chips = [...s.groups, { id: NO_FAMILY_GROUP, name: "No Family Group" }, { id: "__nobody__", name: "No Interest" }];
  const wanted = s.rows.filter((r) => (gid === "__nobody__" ? r.interestCount === 0 : r.interestedByGroup.has(gid)));
  const group = s.groups.find((g) => g.id === gid);
  return (
    <div>
      <div className="flex gap-2 overflow-x-auto px-3 py-2 bg-white border-b sticky top-0 z-10">
        {chips.map((c) => (
          <button key={c.id} onClick={() => setGid(c.id)} className={"shrink-0 px-3 py-1 rounded-full text-sm border cursor-pointer " + (c.id === gid ? "bg-purple-700 text-white border-purple-700" : "bg-white text-gray-700")}>{c.name}</button>
        ))}
      </div>
      <div className="px-3 py-2 text-xs text-gray-500">{wanted.length} Items{group ? " " + group.name + " wants" : ""}</div>
      <ul className="bg-white divide-y">
        {wanted.map((r) => {
          const d = s.dist(r);
          const on = group ? isRecipient(d, group.id) : false;
          const others = s.groups.filter((g) => g.id !== gid && r.interestedByGroup.has(g.id)).map((g) => g.name);
          return (
            <li key={r.item.id} className="px-3 py-2.5 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm"><span className="text-gray-400 mr-1">#{r.item.number}</span>{r.item.title}</div>
                <div className="text-xs text-gray-500">{group ? names(r.interestedByGroup.get(gid)).join(", ") : ""}{others.length ? " · also wanted by " + others.join(", ") : ""}</div>
                <div className="text-xs text-gray-700">{label(d, s.groups)}</div>
              </div>
              {group && (
                <button onClick={() => s.setDist(r.item.id, toggleRecipient(d, group.id, !on))} className={"shrink-0 px-3 py-1.5 rounded-lg text-sm cursor-pointer " + (on ? "bg-emerald-600 text-white" : "border border-emerald-600 text-emerald-700")}>{on ? "Given ✓" : "Give"}</button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
