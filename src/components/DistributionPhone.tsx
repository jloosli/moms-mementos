import { useMemo, useState } from "react";
import type { InterestRecord } from "../lib/adminInterests";
import { NOT_GIVEN, UNDECIDED, isRecipient, type Distribution, type DistributionStatus } from "../lib/distribution";
import {
  NO_FAMILY_GROUP,
  STATUS_LABEL,
  alsoWantedBy,
  chipRows,
  distributionChips,
  distributionStatusText,
  type DistributionRow,
} from "../lib/distributionTable";
import { byName, type NamesById } from "../lib/names";
import Modal from "./Modal";

const names = (interests: InterestRecord[] | undefined) => (interests ?? []).map((i) => i.displayName || i.email);

interface Props {
  rows: DistributionRow[];
  groups: NamesById;
  status: DistributionStatus | "";
  /** Changing the Status filter (or the chip) clears the pinned Items. */
  onStatusChange: (status: DistributionStatus | "") => void;
  onChipChange: () => void;
  pinned: ReadonlySet<string>;
  pendingId: string | null;
  tick: (row: DistributionRow, groupId: string, ticked: boolean) => void;
  record: (row: DistributionRow, next: Distribution) => void;
}

/**
 * Distribution at phone widths: one Family Group at a time (chips), the Items
 * it wants with a Give / Given ✓ button each, and a bottom sheet per Item with
 * every Family Group's Recipient checkbox and Not given / Undecided.
 * Writes go through the same tick/record as the desktop table.
 */
export default function DistributionPhone({ rows, groups, status, onStatusChange, onChipChange, pinned, pendingId, tick, record }: Props) {
  const chips = useMemo(() => distributionChips(groups), [groups]);
  const [chipId, setChipId] = useState<string>(() => chips[0].id);
  // A deleted Family Group's chip falls back to the first one.
  const chip = chips.find((c) => c.id === chipId) ?? chips[0];
  const shown = useMemo(() => chipRows(rows, chip.id, status, pinned), [rows, chip.id, status, pinned]);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.item.id === openId);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Family Group">
        {chips.map((c) => (
          <button
            key={c.id}
            aria-pressed={c.id === chip.id}
            onClick={() => {
              setChipId(c.id);
              onChipChange();
            }}
            className={`px-3 py-1 rounded-full text-sm border cursor-pointer ${
              c.id === chip.id ? "bg-purple-700 text-white border-purple-700" : "bg-white text-gray-700 border-gray-300"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <select
        aria-label="Status"
        value={status}
        onChange={(e) => onStatusChange(e.target.value as DistributionStatus | "")}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white mb-3 w-full"
      >
        <option value="">All statuses</option>
        {(Object.keys(STATUS_LABEL) as DistributionStatus[]).map((s) => (
          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
        ))}
      </select>

      <ul className="bg-white rounded-lg border divide-y">
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">No Items match.</li>}
        {shown.map((row) => {
          const { item } = row;
          const given = chip.isFamilyGroup && isRecipient(item.distribution, chip.id);
          const others = alsoWantedBy(row, chip.id, groups);
          const who = chip.id === NO_FAMILY_GROUP || chip.isFamilyGroup ? names(row.interestedByGroup.get(chip.id)) : [];
          return (
            <li key={item.id} className="px-3 py-2.5 flex items-center gap-3">
              <button onClick={() => setOpenId(item.id)} className="flex-1 min-w-0 text-left cursor-pointer">
                <div className="text-sm text-gray-900 break-words">
                  <span className="text-gray-500 mr-1">#{item.number}</span>
                  {item.title}
                </div>
                {(who.length > 0 || others.length > 0) && (
                  <div className="text-xs text-gray-500 break-words">
                    {who.join(", ")}
                    {who.length > 0 && others.length > 0 && " · "}
                    {others.length > 0 && `also wanted by ${others.join(", ")}`}
                  </div>
                )}
                <div className="text-xs text-gray-700">{distributionStatusText(item.distribution, groups)}</div>
              </button>
              {chip.isFamilyGroup && (
                <button
                  onClick={() => tick(row, chip.id, !given)}
                  disabled={pendingId === item.id}
                  aria-label={`${given ? "Untick" : "Give"} #${item.number} ${item.title} ${given ? "from" : "to"} ${chip.name}`}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-sm cursor-pointer disabled:opacity-50 ${
                    given ? "bg-emerald-600 text-white" : "border border-emerald-600 text-emerald-700"
                  }`}
                >
                  {given ? "Given ✓" : "Give"}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {open && (
        <ItemSheet row={open} groups={groups} busy={pendingId === open.item.id} tick={tick} record={record} onClose={() => setOpenId(null)} />
      )}
    </div>
  );
}

function ItemSheet({
  row,
  groups,
  busy,
  tick,
  record,
  onClose,
}: {
  row: DistributionRow;
  groups: NamesById;
  busy: boolean;
  tick: Props["tick"];
  record: Props["record"];
  onClose: () => void;
}) {
  const { item } = row;
  const d = item.distribution;
  const headingId = `distribution-sheet-${item.id}`;
  const noGroup = names(row.interestedByGroup.get(NO_FAMILY_GROUP));
  return (
    <Modal labelledBy={headingId} onClose={onClose} align="bottom" panelClassName="bg-white w-full rounded-t-2xl p-4 max-h-[85vh] overflow-y-auto">
      <div className="flex justify-between gap-3 mb-2">
        <h3 id={headingId} className="font-semibold text-gray-900 break-words min-w-0">
          <span className="text-gray-500 mr-1">#{item.number}</span>
          {item.title}
        </h3>
        <button onClick={onClose} className="text-purple-700 text-sm shrink-0 cursor-pointer">Done</button>
      </div>
      <p className="text-xs text-gray-500 mb-3">
        {row.interestCount} {row.interestCount === 1 ? "Interest" : "Interests"} · {distributionStatusText(d, groups)}
      </p>
      {byName(groups).map((g) => {
        const ticked = isRecipient(d, g.id);
        const who = names(row.interestedByGroup.get(g.id));
        return (
          <label key={g.id} className={`flex gap-3 items-start p-2 rounded-lg mb-1 cursor-pointer ${ticked ? "bg-emerald-50" : ""}`}>
            <input
              type="checkbox"
              className="mt-1 w-5 h-5"
              checked={ticked}
              disabled={busy}
              onChange={(e) => tick(row, g.id, e.target.checked)}
              aria-label={`Give #${item.number} ${item.title} to ${g.name}`}
            />
            <span className="text-sm min-w-0">
              <span className="font-medium text-gray-900">{g.name}</span>
              <br />
              <span className="text-xs text-gray-500 break-words">{who.length ? who.join(", ") : "No Interest"}</span>
            </span>
          </label>
        );
      })}
      {noGroup.length > 0 && <p className="text-xs text-gray-500 p-2 break-words">No Family Group: {noGroup.join(", ")}</p>}
      <div className="flex gap-4 p-2 text-sm">
        {d.status !== "notGiven" && (
          <button onClick={() => record(row, NOT_GIVEN)} disabled={busy} className="text-purple-700 underline cursor-pointer disabled:opacity-50">
            Not given
          </button>
        )}
        {d.status !== "undecided" && (
          <button onClick={() => record(row, UNDECIDED)} disabled={busy} className="text-purple-700 underline cursor-pointer disabled:opacity-50">
            Undecided
          </button>
        )}
      </div>
    </Modal>
  );
}
