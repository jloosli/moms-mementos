import { useMemo, useState } from "react";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { useCurrentEstate } from "./EstateLayout";
import { useEstateItems, useEstateLists, useFamilyGroups, useMyInterestItemIds } from "../lib/estateHooks";
import { distributionLabel } from "../lib/distribution";
import { filterAndSortItems, type GalleryItem, type GallerySort, type GalleryView } from "../lib/gallery";
import Header from "../components/Header";
import ItemCard from "../components/ItemCard";
import ItemForm from "../components/ItemForm";

const selectClass =
  "px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-500";

/** /e/:slug/ — the Estate's Items and the Member's own Interests. */
export default function GalleryPage() {
  const { user } = useAuth();
  const estate = useCurrentEstate();
  const { items, loading } = useEstateItems(estate.id);
  const lists = useEstateLists(estate.id);
  const groups = useFamilyGroups(estate.id);
  const myFamilyGroupId = estate.familyGroupId ?? null;
  const { ids: interestedItemIds } = useMyInterestItemIds(estate.id, user!.uid);
  const [view, setView] = useState<GalleryView>({
    search: "",
    categoryId: "",
    locationId: "",
    sort: "title-asc",
    onlyMine: false,
    givenToMyGroup: false,
  });
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [editing, setEditing] = useState<GalleryItem | null>(null);
  const isEstateAdmin = estate.role === "estateAdmin";
  const update = (patch: Partial<GalleryView>) => setView((v) => ({ ...v, ...patch }));

  const shown = useMemo(
    () => filterAndSortItems(items, view, lists, interestedItemIds, myFamilyGroupId),
    [items, view, lists, interestedItemIds, myFamilyGroupId]
  );
  const byName = (entries: Record<string, string>) =>
    Object.entries(entries).sort((a, b) => a[1].localeCompare(b[1]));

  async function toggleInterest(itemId: string) {
    const ref = doc(db, "estates", estate.id, "interests", `${user!.uid}_${itemId}`);
    setToggleError(null);
    try {
      if (interestedItemIds.has(itemId)) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          uid: user!.uid,
          itemId,
          email: user!.email || "",
          displayName: user!.displayName || "",
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error(err);
      setToggleError("Your Interest couldn't be saved. Please try again.");
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header estate={estate} />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-1">{estate.name}</h2>
          {estate.welcomeNote ? (
            <p className="text-gray-700 text-sm whitespace-pre-line">{estate.welcomeNote}</p>
          ) : (
            <p className="text-gray-500 text-sm">Browse Items and say which ones you're interested in</p>
          )}
        </div>

        {!estate.interestsOpen && (
          <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-amber-50 text-amber-900 border border-amber-200">
            Interests are closed, so they can't be added or removed right now.
          </div>
        )}
        {toggleError && (
          <div className="mb-4 px-4 py-2 rounded-lg text-sm bg-red-50 text-red-800 border border-red-200">
            {toggleError}
          </div>
        )}

        <div className="flex flex-wrap gap-3 mb-6 items-center">
          <input
            type="text"
            placeholder="Search by title or Item number..."
            value={view.search}
            onChange={(e) => update({ search: e.target.value })}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm flex-1 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
          <select value={view.categoryId} onChange={(e) => update({ categoryId: e.target.value })} className={selectClass}>
            <option value="">All Categories</option>
            {byName(lists.categories).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select value={view.locationId} onChange={(e) => update({ locationId: e.target.value })} className={selectClass}>
            <option value="">All Locations</option>
            {byName(lists.locations).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select value={view.sort} onChange={(e) => update({ sort: e.target.value as GallerySort })} className={selectClass}>
            <option value="title-asc">Title A-Z</option>
            <option value="title-desc">Title Z-A</option>
            <option value="category">Category</option>
            <option value="location">Location</option>
            <option value="newest">Newest first</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={view.onlyMine}
              onChange={(e) => update({ onlyMine: e.target.checked })}
              className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500"
            />
            My interests only
          </label>
          <label
            className={`flex items-center gap-2 text-sm whitespace-nowrap ${myFamilyGroupId ? "text-gray-700 cursor-pointer" : "text-gray-400"}`}
            title={myFamilyGroupId ? undefined : "You aren't in a Family Group"}
          >
            <input
              type="checkbox"
              checked={view.givenToMyGroup}
              disabled={!myFamilyGroupId && !view.givenToMyGroup}
              onChange={(e) => update({ givenToMyGroup: e.target.checked })}
              className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500"
            />
            Given to my Family Group
          </label>
        </div>

        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading Items...</div>
        ) : (
          <>
            <p className="text-sm text-gray-500 mb-4">
              {shown.length} item{shown.length !== 1 ? "s" : ""}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {shown.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  categoryName={(item.categoryId && lists.categories[item.categoryId]) || ""}
                  locationName={(item.locationId && lists.locations[item.locationId]) || ""}
                  isInterested={interestedItemIds.has(item.id)}
                  interestsOpen={estate.interestsOpen}
                  onToggleInterest={toggleInterest}
                  onEdit={isEstateAdmin ? setEditing : undefined}
                  distributionLabel={distributionLabel(item.distribution, groups)}
                />
              ))}
            </div>
            {shown.length === 0 && (
              <div className="text-center py-12 text-gray-500">
                {items.length === 0 ? "No Items yet." : "No Items match your filters."}
              </div>
            )}
          </>
        )}
      </main>
      {editing && (
        <ItemForm estateId={estate.id} lists={lists} item={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
