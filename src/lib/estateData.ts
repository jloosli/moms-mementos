import {
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  type Firestore,
} from "firebase/firestore";
import type { MyEstate, Role } from "./estates";

/**
 * "Which Estates am I in?": a collection-group query on members where
 * uid == me, then each Estate doc. Sorted by name.
 */
export async function fetchMyEstates(db: Firestore, uid: string): Promise<MyEstate[]> {
  const memberSnap = await getDocs(query(collectionGroup(db, "members"), where("uid", "==", uid)));
  const estates = await Promise.all(
    memberSnap.docs.map(async (memberDoc): Promise<MyEstate | null> => {
      const estateRef = memberDoc.ref.parent.parent;
      if (!estateRef) return null;
      const estateSnap = await getDoc(doc(db, "estates", estateRef.id));
      if (!estateSnap.exists()) return null;
      const data = estateSnap.data();
      return {
        id: estateSnap.id,
        slug: String(data.slug ?? ""),
        name: String(data.name ?? ""),
        role: (memberDoc.data().role === "estateAdmin" ? "estateAdmin" : "member") as Role,
        interestsOpen: data.interestsOpen !== false,
        welcomeNote: typeof data.welcomeNote === "string" ? data.welcomeNote : "",
      };
    }),
  );
  return estates
    .filter((e): e is MyEstate => e !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}
