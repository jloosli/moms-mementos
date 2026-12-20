import { useEffect, useState } from "react";
import {
  collection,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type { EstateLists, GalleryItem, Photo } from "./gallery";
import type { InterestRecord } from "./adminInterests";
import { readDistribution } from "./distribution";
import { toInterestRecord } from "./interests";
import type { NamesById } from "./names";

/** Turns an estates/{id}/items doc into the shape the app shows. */
export function toGalleryItem(id: string, data: DocumentData): GalleryItem {
  const createdAt = data.createdAt as Timestamp | undefined;
  return {
    id,
    number: typeof data.number === "number" ? data.number : 0,
    title: String(data.title ?? ""),
    description: String(data.description ?? ""),
    photos: Array.isArray(data.photos) ? (data.photos as Photo[]) : [],
    categoryId: data.categoryId ?? null,
    locationId: data.locationId ?? null,
    createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : 0,
    distribution: readDistribution(data),
  };
}

/** Live Items of one Estate. */
export function useEstateItems(estateId: string) {
  const [state, setState] = useState<{ estateId: string; items: GalleryItem[] } | null>(null);
  useEffect(
    () =>
      onSnapshot(
        collection(db, "estates", estateId, "items"),
        (snap) =>
          setState({ estateId, items: snap.docs.map((d) => toGalleryItem(d.id, d.data())) }),
        (err) => {
          console.error("Could not load Items", err);
          setState({ estateId, items: [] });
        }
      ),
    [estateId]
  );
  const current = state?.estateId === estateId ? state : null;
  return { items: current?.items ?? [], loading: !current };
}

function useNamedList(estateId: string, name: "categories" | "locations" | "familyGroups") {
  const [state, setState] = useState<{ estateId: string; entries: NamesById } | null>(null);
  useEffect(
    () =>
      onSnapshot(
        collection(db, "estates", estateId, name),
        (snap) => {
          const entries: NamesById = {};
          for (const d of snap.docs) entries[d.id] = String(d.data().name ?? "");
          setState({ estateId, entries });
        },
        (err) => console.error(`Could not load ${name}`, err)
      ),
    [estateId, name]
  );
  return state?.estateId === estateId ? state.entries : {};
}

/** Live Category and Location lists of one Estate. */
export function useEstateLists(estateId: string): EstateLists {
  return {
    categories: useNamedList(estateId, "categories"),
    locations: useNamedList(estateId, "locations"),
  };
}

/** Live Family Groups of one Estate (ID -> name). */
export function useFamilyGroups(estateId: string): NamesById {
  return useNamedList(estateId, "familyGroups");
}

/**
 * Watches the Interests of every Member of one Estate (Estate Admins only).
 * Returns the unsubscribe.
 */
export function watchEstateInterests(
  estateId: string,
  onChange: (interests: InterestRecord[]) => void,
  onError: (err: Error) => void,
): () => void {
  return onSnapshot(
    collection(db, "estates", estateId, "interests"),
    (snap) => onChange(snap.docs.map((d) => toInterestRecord(d.data()))),
    onError,
  );
}

/** Live Interests of every Member of one Estate (Estate Admins only). null while loading. */
export function useEstateInterests(estateId: string): InterestRecord[] | null {
  const [state, setState] = useState<{ estateId: string; interests: InterestRecord[] } | null>(null);
  useEffect(
    () =>
      watchEstateInterests(
        estateId,
        (interests) => setState({ estateId, interests }),
        (err) => {
          console.error("Could not load Interests", err);
          setState({ estateId, interests: [] });
        }
      ),
    [estateId]
  );
  return state?.estateId === estateId ? state.interests : null;
}

/** Live IDs of the Items the signed-in Member is interested in, in one Estate. */
export function useMyInterestItemIds(estateId: string, uid: string) {
  const [state, setState] = useState<{ key: string; ids: Set<string> } | null>(null);
  const key = `${estateId}/${uid}`;
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "estates", estateId, "interests"), where("uid", "==", uid)),
        (snap) => setState({ key, ids: new Set(snap.docs.map((d) => String(d.data().itemId))) }),
        (err) => {
          console.error("Could not load Interests", err);
          setState({ key, ids: new Set() });
        }
      ),
    [estateId, uid, key]
  );
  const current = state?.key === key ? state : null;
  return { ids: current?.ids ?? new Set<string>(), loading: !current };
}
