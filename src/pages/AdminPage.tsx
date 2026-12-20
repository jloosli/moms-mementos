import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import Header from "../components/Header";
import ItemForm from "../components/ItemForm";
import BatchAddForm from "../components/BatchAddForm";
import ListsManager from "../components/ListsManager";
import EstateSettingsForm from "../components/EstateSettingsForm";
import MembersArea from "../components/MembersArea";
import DistributionArea from "../components/DistributionArea";
import { useCurrentEstate } from "./EstateLayout";
import { useEstateInterests, useEstateItems, useEstateLists, useFamilyGroups } from "../lib/estateHooks";
import { matchesSearch, type GalleryItem } from "../lib/gallery";
import { groupInterestsByItem } from "../lib/adminInterests";
import { useSearchParams } from "react-router-dom"; // PROTOTYPE
import AddItemFlowPrototype from "./AddItemFlow.prototype"; // PROTOTYPE

/** /e/:slug/admin — Estate Admins only; others go back to the gallery. */
export default function AdminPage() {
  const estate = useCurrentEstate();
  const [protoParams] = useSearchParams(); // PROTOTYPE
  if (estate.role !== "estateAdmin") {
    return <Navigate to={`/e/${estate.slug}/`} replace />;
  }
  if (!import.meta.env.PROD && protoParams.get("proto") === "add") return <AddItemFlowPrototype />; // PROTOTYPE
  return <AdminDashboard />;
}

function AdminDashboard() {
  const estate = useCurrentEstate();
  const { items, loading: itemsLoading } = useEstateItems(estate.id);
  const lists = useEstateLists(estate.id);
  const interests = useEstateInterests(estate.id);
  const groups = useFamilyGroups(estate.id);
  const [filterCategory, setFilterCategory] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  // null: closed; "new": Add Item; otherwise the Item being edited.
  const [editing, setEditing] = useState<GalleryItem | "new" | null>(null);
  const [batchAdding, setBatchAdding] = useState(false);


  const loading = itemsLoading || interests === null;
  const allInterests = useMemo(() => interests ?? [], [interests]);
  const interestsByItem = useMemo(() => groupInterestsByItem(allInterests), [allInterests]);
  const categoryOptions = Object.entries(lists.categories).sort((a, b) => a[1].localeCompare(b[1]));

  // Sorted by Interest count, highest first.
  const filteredItems = items
    .filter(
      (item) =>
        (!filterCategory || item.categoryId === filterCategory) && matchesSearch(item, searchQuery)
    )
    .sort(
      (a, b) =>
        (interestsByItem.get(b.id)?.length ?? 0) - (interestsByItem.get(a.id)?.length ?? 0) ||
        a.number - b.number
    );

  const totalInterests = allInterests.length;
  const itemsWithInterest = interestsByItem.size;
  const uniqueUsers = new Set(allInterests.map((i) => i.uid)).size;

  return (
    <div className="min-h-screen bg-gray-50">
      <Header estate={estate} />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <EstateSettingsForm estate={estate} />

        <MembersArea estate={estate} />

        <h2 className="text-2xl font-bold text-gray-900 mb-4">
          {estate.name} — Items
        </h2>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-purple-700">
              {totalInterests}
            </div>
            <div className="text-sm text-gray-500">Total Interests</div>
          </div>
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-purple-700">
              {itemsWithInterest}
            </div>
            <div className="text-sm text-gray-500">Items with Interest</div>
          </div>
          <div className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-purple-700">
              {uniqueUsers}
            </div>
            <div className="text-sm text-gray-500">Active Users</div>
          </div>
        </div>

        {/* Filters & Export */}
        <div className="flex flex-wrap gap-3 mb-4 items-center">
          <input
            type="text"
            placeholder="Search by title or Item number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm flex-1 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
          >
            <option value="">All Categories</option>
            {categoryOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setEditing("new")}
            className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 transition-colors cursor-pointer"
          >
            Add Item
          </button>
          <button
            onClick={() => setBatchAdding(true)}
            className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 transition-colors cursor-pointer"
          >
            Batch add
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading...</div>
        ) : (
          // relative: keeps the absolutely positioned sr-only header inside the
          // scroller; otherwise it overflows the page and mobile browsers widen
          // the layout viewport, pushing fixed dialogs off screen (#38).
          <div className="relative bg-white rounded-lg border overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-700">
                    Item number
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-700">
                    Item
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-700">
                    Category
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-700">
                    Location
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-700">
                    Interested Users
                  </th>
                  <th className="px-4 py-3 font-medium text-gray-700 text-center">
                    Count
                  </th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredItems.map((item) => {
                  const users = interestsByItem.get(item.id) ?? [];
                  return (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">
                        {item.number}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900">
                        {item.title}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {(item.categoryId && lists.categories[item.categoryId]) || ""}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {(item.locationId && lists.locations[item.locationId]) || ""}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {users.length > 0
                          ? users
                              .map((u) => u.displayName || u.email)
                              .join(", ")
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                            users.length > 0
                              ? "bg-purple-100 text-purple-800"
                              : "bg-gray-100 text-gray-500"
                          }`}
                        >
                          {users.length}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setEditing(item)}
                          className="text-purple-700 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && (
          <DistributionArea estate={estate} items={items} lists={lists} interests={allInterests} groups={groups} />
        )}

        <h3 className="text-xl font-bold text-gray-900 mt-10 mb-4">Categories &amp; Locations</h3>
        <ListsManager estateId={estate.id} lists={lists} items={items} />
      </main>
      {editing && (
        <ItemForm
          estateId={estate.id}
          lists={lists}
          item={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {batchAdding && <BatchAddForm estateId={estate.id} lists={lists} onClose={() => setBatchAdding(false)} />}
    </div>
  );
}
