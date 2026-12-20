import { useState } from "react";
import ItemForm from "../../components/ItemForm";
import BatchAddForm from "../../components/BatchAddForm";
import { matchesSearch, type GalleryItem } from "../../lib/gallery";
import { useAdminData } from "./adminContext";

/** /e/:slug/admin/items — search, Category filter, Add Item, Batch add and the Item table. */
export default function ItemsArea() {
  const { estate, items, lists, interestsByItem, loading } = useAdminData();
  const [filterCategory, setFilterCategory] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  // null: closed; "new": Add Item; otherwise the Item being edited.
  const [editing, setEditing] = useState<GalleryItem | "new" | null>(null);
  const [batchAdding, setBatchAdding] = useState(false);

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

  return (
    <>
      <h2 className="text-2xl font-bold text-gray-900 mb-4">Items</h2>

      {/* Filters & add */}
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
                const count = interestsByItem.get(item.id)?.length ?? 0;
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
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          count > 0
                            ? "bg-purple-100 text-purple-800"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {count}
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
      {editing && (
        <ItemForm
          estateId={estate.id}
          lists={lists}
          item={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {batchAdding && <BatchAddForm estateId={estate.id} lists={lists} onClose={() => setBatchAdding(false)} />}
    </>
  );
}
