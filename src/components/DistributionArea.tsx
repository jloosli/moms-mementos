import { useMemo, useState } from "react";
import type { MyEstate } from "../lib/estates";
import { db } from "../lib/firebase";
import type { InterestRecord } from "../lib/adminInterests";
import { NOT_GIVEN, UNDECIDED, isRecipient, type Distribution, type DistributionStatus } from "../lib/distribution";
import { setDistribution, setRecipient } from "../lib/distributionData";
import {
  DEFAULT_DISTRIBUTION_FILTER,
  NO_FAMILY_GROUP,
  STATUS_LABEL,
  distributionCsv,
  distributionRows,
  familyGroupFilterOptions,
  filterDistributionRows,
  distributionStatusText,
  type DistributionFilter,
  type DistributionRow,
} from "../lib/distributionTable";
import type { EstateLists, GalleryItem } from "../lib/gallery";
import { useMembersAndInvites } from "../lib/memberHooks";
import { byName, type NamesById } from "../lib/names";
import DistributionPhone from "./DistributionPhone";

const selectClass = "px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white";
const names = (interests: InterestRecord[] | undefined) => (interests ?? []).map((i) => i.displayName || i.email);

/**
 * Distribution in its admin area. Desktop: one table of Items, a column per
 * Family Group listing its interested Members (plus No Family Group), with
 * Recipients ticked inline or the Item marked Not given, and the CSV export.
 * Phones (below md): DistributionPhone, one Family Group at a time. Both share
 * the Status filter, pinned Items and writes.
 */
export default function DistributionArea({
  estate,
  items,
  lists,
  interests,
  groups,
}: {
  estate: MyEstate;
  items: GalleryItem[];
  lists: EstateLists;
  interests: InterestRecord[];
  groups: NamesById;
}) {
  // Family Group columns need the member records: until they load (or if they
  // fail) the table and the CSV would put everyone under No Family Group.
  const { members, loading: membersLoading, error: membersError } = useMembersAndInvites(estate.id);
  const memberGroups = useMemo(() => new Map(members.map((m) => [m.uid, m.familyGroupId ?? null])), [members]);
  const rows = useMemo(() => distributionRows(items, interests, memberGroups, groups), [items, interests, memberGroups, groups]);
  const [filter, setFilter] = useState<DistributionFilter>(DEFAULT_DISTRIBUTION_FILTER);
  // Items edited since the filters last changed stay visible, so several
  // Recipients can be ticked in a row under the "Undecided" filter.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(() => new Set());
  const shown = useMemo(() => filterDistributionRows(rows, filter, pinned), [rows, filter, pinned]);
  const columns = useMemo(() => byName(groups), [groups]);
  const groupFilter = useMemo(() => familyGroupFilterOptions(rows, groups), [rows, groups]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<DistributionFilter>) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPinned(new Set());
  };

  const record = (row: DistributionRow, next: Distribution) =>
    save(row, () => setDistribution({ db, estateId: estate.id }, row.item.id, next));
  const tick = (row: DistributionRow, groupId: string, ticked: boolean) =>
    save(row, () => setRecipient({ db, estateId: estate.id }, row.item.id, groupId, ticked));

  async function save(row: DistributionRow, write: () => Promise<void>) {
    setPendingId(row.item.id);
    setPinned((p) => new Set(p).add(row.item.id));
    setError(null);
    try {
      await write();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the Distribution.");
    } finally {
      setPendingId(null);
    }
  }

  function exportCsv() {
    const csv = distributionCsv(rows, lists, groups);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${estate.slug}-distribution.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section>
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      {membersError ? (
        <p className="text-sm text-red-600">Could not load the Members, so Distribution can't be shown: {membersError}</p>
      ) : membersLoading ? (
        <p className="text-sm text-gray-500">Loading Members...</p>
      ) : (
        <>
        <div className="md:hidden">
          <DistributionPhone
            rows={rows}
            groups={groups}
            status={filter.status}
            onStatusChange={(status) => update({ status })}
            onChipChange={() => setPinned(new Set())}
            pinned={pinned}
            pendingId={pendingId}
            tick={tick}
            record={record}
          />
        </div>

        <div className="hidden md:block">
        <div className="flex flex-wrap gap-3 mb-4 items-center">
          <select aria-label="Category" value={filter.categoryId} onChange={(e) => update({ categoryId: e.target.value })} className={selectClass}>
            <option value="">All Categories</option>
            {byName(lists.categories).map(({ id, name }) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <select aria-label="Location" value={filter.locationId} onChange={(e) => update({ locationId: e.target.value })} className={selectClass}>
            <option value="">All Locations</option>
            {byName(lists.locations).map(({ id, name }) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <select
            aria-label="Status"
            value={filter.status}
            onChange={(e) => update({ status: e.target.value as DistributionStatus | "" })}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {(Object.keys(STATUS_LABEL) as DistributionStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
          <select
            aria-label="Family Group"
            value={filter.familyGroupId}
            onChange={(e) => update({ familyGroupId: e.target.value })}
            className={selectClass}
          >
            <option value="">All Family Groups</option>
            {groupFilter.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.wanted} wanted, {g.received} received)
              </option>
            ))}
          </select>
          <button
            onClick={exportCsv}
            className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 transition-colors cursor-pointer"
          >
            Export CSV
          </button>
        </div>

        <div className="relative bg-white rounded-lg border overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-3 py-3 font-medium text-gray-700">Item</th>
                <th className="px-3 py-3 font-medium text-gray-700 text-center">Interests</th>
                {columns.map((g) => (
                  <th key={g.id} className="px-3 py-3 font-medium text-gray-700">{g.name}</th>
                ))}
                <th className="px-3 py-3 font-medium text-gray-700">No Family Group</th>
                <th className="px-3 py-3 font-medium text-gray-700">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.length === 0 && (
                <tr>
                  <td colSpan={columns.length + 4} className="px-3 py-6 text-center text-gray-500">
                    No Items match.
                  </td>
                </tr>
              )}
              {shown.map((row) => {
                const { item } = row;
                const d = item.distribution;
                const busy = pendingId === item.id;
                return (
                  <tr key={item.id} className="align-top">
                    <td className="px-3 py-3 text-gray-900">
                      <span className="text-gray-500 mr-1">#{item.number}</span>
                      {item.title}
                    </td>
                    <td className="px-3 py-3 text-center text-gray-600">{row.interestCount}</td>
                    {columns.map((g) => {
                      const ticked = isRecipient(d, g.id);
                      return (
                        <td key={g.id} className={`px-3 py-3 ${ticked ? "bg-emerald-50" : ""}`}>
                          <label className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer mb-1">
                            <input
                              type="checkbox"
                              checked={ticked}
                              disabled={busy}
                              onChange={(e) => tick(row, g.id, e.target.checked)}
                              aria-label={`Give #${item.number} ${item.title} to ${g.name}`}
                            />
                            Recipient
                          </label>
                          <div className="text-gray-600">{names(row.interestedByGroup.get(g.id)).join(", ")}</div>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 text-gray-600">{names(row.interestedByGroup.get(NO_FAMILY_GROUP)).join(", ")}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-gray-800 mb-1">
                        {distributionStatusText(d, groups)}
                      </div>
                      <div className="flex gap-2 text-xs">
                        {d.status !== "notGiven" && (
                          <button onClick={() => record(row, NOT_GIVEN)} disabled={busy} className="text-purple-700 hover:underline cursor-pointer disabled:opacity-50">
                            Not given
                          </button>
                        )}
                        {d.status !== "undecided" && (
                          <button onClick={() => record(row, UNDECIDED)} disabled={busy} className="text-purple-700 hover:underline cursor-pointer disabled:opacity-50">
                            Undecided
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </div>
        </>
      )}
    </section>
  );
}
