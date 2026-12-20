/**
 * Pure planning for migrate-to-estates: turns the old top-level data into
 * what the "portia" Estate should contain. No I/O here.
 */
import { interestId } from "../../src/lib/interests";

export interface OldUser {
  uid: string;
  email?: string;
  displayName?: string;
  isAdmin?: boolean;
}

export interface OldItem {
  id: string;
  title?: string;
  imageUrl?: string;
  imageUrls?: string[];
  category?: string;
  location?: string;
}

export interface OldInterest {
  id: string;
  userId: string;
  itemId: string;
  userEmail?: string;
  userName?: string;
  createdAt?: unknown;
}

export interface OldData {
  users: OldUser[];
  items: OldItem[];
  interests: OldInterest[];
}

export type Role = "member" | "estateAdmin";

export interface PlannedMember {
  uid: string;
  role: Role;
  email: string;
  displayName: string;
}

export interface ListEntry {
  id: string;
  name: string;
}

/** Where a photo comes from: an existing Storage object, or a URL to download once. */
export type PhotoSource =
  | { kind: "storage"; oldPath: string; fileId: string }
  | { kind: "download"; url: string; fileId: string };

export interface PlannedItem {
  id: string;
  number: number;
  title: string;
  photos: PhotoSource[];
  categoryId: string | null;
  locationId: string | null;
}

export interface PlannedInterest {
  id: string;
  uid: string;
  itemId: string;
  email: string;
  displayName: string;
  createdAt: unknown;
}

export type OrphanReason = "deletedItem" | "excludedPerson" | "notAMember" | "duplicate";

/** An old Interest that is deliberately not copied, with the reason. */
export interface Orphan {
  oldId: string;
  uid: string;
  itemId: string;
  reason: OrphanReason;
}

export interface Plan {
  members: PlannedMember[];
  excludedUsers: OldUser[];
  categories: ListEntry[];
  locations: ListEntry[];
  items: PlannedItem[];
  itemCounter: number;
  interests: PlannedInterest[];
  orphans: Orphan[];
}

export interface PlanOptions {
  exclude?: string[];
}

export function planMigration(old: OldData, opts: PlanOptions = {}): Plan {
  const excluded = new Set(opts.exclude ?? []);
  const members: PlannedMember[] = [];
  const excludedUsers: OldUser[] = [];
  for (const user of old.users) {
    if (excluded.has(user.uid)) {
      excludedUsers.push(user);
      continue;
    }
    members.push({
      uid: user.uid,
      role: user.isAdmin === true ? "estateAdmin" : "member",
      email: user.email ?? "",
      displayName: user.displayName ?? "",
    });
  }
  const categories = buildList(old.items.map((i) => i.category));
  const locations = buildList(old.items.map((i) => i.location));

  const items: PlannedItem[] = old.items
    .map((item) => ({
      id: item.id,
      number: 0,
      title: item.title?.trim() || "Untitled",
      photos: photoUrls(item).map(photoSource),
      categoryId: categories.idFor(item.category),
      locationId: locations.idFor(item.location),
    }))
    .sort((a, b) => compareText(a.title, b.title) || compareIds(a.id, b.id));
  items.forEach((item, i) => (item.number = i + 1));

  const memberIds = new Set(members.map((m) => m.uid));
  const itemIds = new Set(items.map((i) => i.id));
  const orphans: Orphan[] = [];
  const kept = new Map<string, OldInterest[]>();
  for (const interest of old.interests) {
    const { id: oldId, userId: uid, itemId } = interest;
    const reason: OrphanReason | null = excluded.has(uid)
      ? "excludedPerson"
      : !memberIds.has(uid)
        ? "notAMember"
        : !itemIds.has(itemId)
          ? "deletedItem"
          : null;
    if (reason) {
      orphans.push({ oldId, uid, itemId, reason });
      continue;
    }
    const id = interestId(uid, itemId);
    kept.set(id, [...(kept.get(id) ?? []), interest]);
  }

  const interests: PlannedInterest[] = [];
  for (const [id, group] of kept) {
    const [first, ...dupes] = [...group].sort(
      (a, b) => millis(a.createdAt) - millis(b.createdAt) || compareIds(a.id, b.id),
    );
    for (const d of dupes) orphans.push({ oldId: d.id, uid: d.userId, itemId: d.itemId, reason: "duplicate" });
    interests.push({
      id,
      uid: first.userId,
      itemId: first.itemId,
      email: first.userEmail ?? "",
      displayName: first.userName ?? "",
      createdAt: first.createdAt ?? null,
    });
  }

  return {
    members,
    excludedUsers,
    categories: categories.entries,
    locations: locations.entries,
    items,
    itemCounter: items.length,
    interests,
    orphans,
  };
}

function millis(t: unknown): number {
  const ts = t as { toMillis?: () => number; seconds?: number } | null | undefined;
  if (typeof ts?.toMillis === "function") return ts.toMillis();
  if (typeof ts?.seconds === "number") return ts.seconds * 1000;
  return Number.POSITIVE_INFINITY;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function photoUrls(item: OldItem): string[] {
  const urls = item.imageUrls?.length ? item.imageUrls : [item.imageUrl ?? ""];
  return urls.filter((u) => u && u.trim());
}

/**
 * Old Storage objects were made public and linked as
 * https://storage.googleapis.com/{bucket}/{path}; Firebase download URLs
 * (https://firebasestorage.googleapis.com/v0/b/{bucket}/o/{path}) are accepted
 * too. Anything else is an Airtable-hosted fallback to download.
 */
export function photoSource(url: string): PhotoSource {
  const gcs = url.match(/^https:\/\/storage\.googleapis\.com\/[^/]+\/([^?#]+)/);
  const fb = url.match(/^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?#]+)/);
  const encoded = gcs?.[1] ?? fb?.[1];
  if (encoded) {
    const oldPath = decodeURIComponent(encoded);
    return { kind: "storage", oldPath, fileId: oldPath.split("/").pop()! };
  }
  return { kind: "download", url, fileId: `airtable-${fnv1a(url)}` };
}

/** Stable short hash, so a downloaded photo gets the same file ID on every run. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Values that differ only by case or spacing share a key. */
function listKey(value: string): string {
  return value.replace(/\s+/g, "").toLowerCase();
}

function tidy(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Distinct trimmed values become entries. Each entry is named after its most
 * common spelling (ties: A–Z first) and gets a stable ID derived from its key.
 */
function buildList(values: (string | undefined)[]) {
  const spellings = new Map<string, Map<string, number>>();
  for (const raw of values) {
    if (!raw || !raw.trim()) continue;
    const key = listKey(raw);
    const name = tidy(raw);
    const counts = spellings.get(key) ?? new Map<string, number>();
    counts.set(name, (counts.get(name) ?? 0) + 1);
    spellings.set(key, counts);
  }

  const idByKey = new Map<string, string>();
  const usedIds = new Set<string>();
  const entries: ListEntry[] = [];
  for (const key of [...spellings.keys()].sort()) {
    const base = key.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "entry";
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);
    idByKey.set(key, id);
    const name = [...spellings.get(key)!.entries()].sort(
      ([a, ca], [b, cb]) => cb - ca || compareText(a, b),
    )[0][0];
    entries.push({ id, name });
  }
  entries.sort((a, b) => compareText(a.name, b.name) || a.id.localeCompare(b.id));

  return {
    entries,
    idFor(raw: string | undefined): string | null {
      if (!raw || !raw.trim()) return null;
      return idByKey.get(listKey(raw)) ?? null;
    },
  };
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, "en", { sensitivity: "base", numeric: true });
}
