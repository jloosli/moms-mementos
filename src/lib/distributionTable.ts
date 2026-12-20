import type { AdminItem, InterestRecord } from "./adminInterests";
import { memberLabel } from "./adminInterests";
import { isRecipient, type Distribution, type DistributionStatus } from "./distribution";
import type { EstateLists } from "./gallery";
import { byName, type NamesById } from "./names";

/** The interestedByGroup key for Members in no (existing) Family Group. */
export const NO_FAMILY_GROUP = "";

export interface DistributionItem extends AdminItem {
  distribution: Distribution;
}

/** One row of the Distribution table. */
export interface DistributionRow {
  item: DistributionItem;
  interestCount: number;
  /** Interested Members by Family Group ID, or NO_FAMILY_GROUP. Groups with none are absent. */
  interestedByGroup: Map<string, InterestRecord[]>;
}

/**
 * The Distribution table: each Item with its interested Members grouped by
 * Family Group, sorted by Interest count, highest first, then Item number.
 * memberGroups maps uid to the Member's familyGroupId.
 */
export function distributionRows(
  items: DistributionItem[],
  interests: InterestRecord[],
  memberGroups: Map<string, string | null>,
  groups: NamesById,
): DistributionRow[] {
  const rows = new Map<string, DistributionRow>(
    items.map((item) => [item.id, { item, interestCount: 0, interestedByGroup: new Map() }]),
  );
  for (const interest of interests) {
    const row = rows.get(interest.itemId);
    if (!row) continue;
    const groupId = memberGroups.get(interest.uid);
    const key = groupId && groups[groupId] !== undefined ? groupId : NO_FAMILY_GROUP;
    const list = row.interestedByGroup.get(key) ?? [];
    list.push(interest);
    row.interestedByGroup.set(key, list);
    row.interestCount++;
  }
  return [...rows.values()].sort((a, b) => b.interestCount - a.interestCount || a.item.number - b.item.number);
}

/** A Distribution status to show, or "" for every status. */
export type StatusFilter = DistributionStatus | "";

export interface DistributionFilter {
  categoryId: string;
  locationId: string;
  status: StatusFilter;
  /** Items this group's Members wanted, plus what it has received; "" for all. */
  familyGroupId: string;
}

export const DEFAULT_DISTRIBUTION_FILTER: DistributionFilter = {
  categoryId: "",
  locationId: "",
  status: "undecided",
  familyGroupId: "",
};

const wantedBy = (row: DistributionRow, groupId: string) => (row.interestedByGroup.get(groupId)?.length ?? 0) > 0;
const receivedBy = (row: DistributionRow, groupId: string) =>
  isRecipient(row.item.distribution, groupId);

/**
 * The rows matching the filter. Rows whose Item ID is in pinned stay visible
 * whatever their status, so an Item the Estate Admin has just edited (e.g.
 * ticked a first Recipient) doesn't vanish before they finish with it.
 */
export function filterDistributionRows(
  rows: DistributionRow[],
  filter: DistributionFilter,
  pinned: ReadonlySet<string> = new Set(),
): DistributionRow[] {
  return rows.filter(
    ({ item }, i) =>
      pinned.has(item.id) ||
      (!filter.categoryId || item.categoryId === filter.categoryId) &&
      (!filter.locationId || item.locationId === filter.locationId) &&
      (!filter.status || item.distribution.status === filter.status) &&
      (!filter.familyGroupId || wantedBy(rows[i], filter.familyGroupId) || receivedBy(rows[i], filter.familyGroupId)),
  );
}

/** Family Group filter choices, by name, with how many Items each wanted and received. */
export function familyGroupFilterOptions(
  rows: DistributionRow[],
  groups: NamesById,
): { id: string; name: string; wanted: number; received: number }[] {
  return byName(groups).map(({ id, name }) => ({
    id,
    name,
    wanted: rows.filter((r) => wantedBy(r, id)).length,
    received: rows.filter((r) => receivedBy(r, id)).length,
  }));
}

/** The phone chip for Items nobody has an Interest in. */
export const NO_INTEREST = "__noInterest__";

/** A phone Distribution chip. Only Family Group chips get Give buttons. */
export type DistributionChip =
  | { kind: "familyGroup"; id: string; name: string }
  | { kind: "noFamilyGroup"; id: typeof NO_FAMILY_GROUP; name: string }
  | { kind: "noInterest"; id: typeof NO_INTEREST; name: string };

/** The phone chips: one per Family Group by name, then No Family Group and No Interest. */
export function distributionChips(groups: NamesById): DistributionChip[] {
  return [
    ...byName(groups).map((g) => ({ kind: "familyGroup" as const, ...g })),
    { kind: "noFamilyGroup", id: NO_FAMILY_GROUP, name: "No Family Group" },
    { kind: "noInterest", id: NO_INTEREST, name: "No Interest" },
  ];
}

/**
 * The rows under one phone chip with the Status filter applied: Items the
 * Family Group's Members want, Items wanted by Members in no Family Group, or
 * (NO_INTEREST) Items nobody wants. Pinned Items under the chip stay visible
 * whatever their status, as on desktop.
 */
export function chipRows(
  rows: DistributionRow[],
  chipId: string,
  status: StatusFilter,
  pinned: ReadonlySet<string> = new Set(),
): DistributionRow[] {
  return rows.filter(
    (row) =>
      (chipId === NO_INTEREST ? row.interestCount === 0 : wantedBy(row, chipId)) &&
      (pinned.has(row.item.id) || !status || row.item.distribution.status === status),
  );
}

/** The interested Members under a Family Group (or NO_FAMILY_GROUP), by display name or else email. */
export function interestedNames(row: DistributionRow, groupId: string): string[] {
  return (row.interestedByGroup.get(groupId) ?? []).map((i) => i.displayName || i.email);
}

/** Other Family Groups (not chipId) whose Members want the Item, by name. */
export function alsoWantedBy(row: DistributionRow, chipId: string, groups: NamesById): string[] {
  return byName(groups)
    .filter((g) => g.id !== chipId && wantedBy(row, g.id))
    .map((g) => g.name);
}

export const STATUS_LABEL: Record<DistributionStatus, string> = {
  undecided: "Undecided",
  given: "Given",
  notGiven: "Not given",
};

/** Recipient names, by name. */
export function recipientNames(d: Distribution, groups: NamesById): string[] {
  if (d.status !== "given") return [];
  return d.recipientFamilyGroupIds
    .map((id) => groups[id] ?? "(deleted Family Group)")
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/** An Item's status in words: Undecided, Not given, "Given: <group>" or "Shared: <groups>". */
export function distributionStatusText(d: Distribution, groups: NamesById): string {
  if (d.status !== "given") return STATUS_LABEL[d.status];
  return `${d.recipientFamilyGroupIds.length > 1 ? "Shared" : "Given"}: ${recipientNames(d, groups).join(", ")}`;
}

/**
 * A CSV cell, quoted. A leading =, +, -, @ (or their full-width forms ＝＋－＠),
 * tab, carriage return or line feed gets a leading ' so a spreadsheet shows
 * the text instead of running it as a formula.
 */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r\n＝＋－＠]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * The Distribution CSV: one row per Item, in the order given, with Item
 * number, Title, Category, Location, Interest count, a column per Family
 * Group listing its interested Members, No Family Group, Status, Recipients.
 */
export function distributionCsv(rows: DistributionRow[], lists: EstateLists, groups: NamesById): string {
  const columns = byName(groups);
  const members = (row: DistributionRow, key: string) => (row.interestedByGroup.get(key) ?? []).map(memberLabel).join("; ");
  const table = [
    ["Item number", "Title", "Category", "Location", "Interest count", ...columns.map((g) => g.name), "No Family Group", "Status", "Recipients"],
    ...rows.map((row) => {
      const { item } = row;
      return [
        String(item.number),
        item.title,
        (item.categoryId && lists.categories[item.categoryId]) || "",
        (item.locationId && lists.locations[item.locationId]) || "",
        String(row.interestCount),
        ...columns.map((g) => members(row, g.id)),
        members(row, NO_FAMILY_GROUP),
        STATUS_LABEL[item.distribution.status],
        recipientNames(item.distribution, groups).join("; "),
      ];
    }),
  ];
  return table.map((r) => r.map(csvCell).join(",")).join("\n");
}
