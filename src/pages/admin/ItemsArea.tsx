import { useState } from "react";
import { Link } from "react-router-dom";
import ItemForm from "../../components/ItemForm";
import BatchAddForm from "../../components/BatchAddForm";
import type { GalleryItem } from "../../lib/gallery";
import { filterAdminItems } from "../../lib/adminItems";
import { addItemLinkState, addItemPath } from "../../lib/addItemFlow";
import { useAdminData } from "./adminContext";

/** /e/:slug/admin/items — search, Category filter, Add Item, Batch add and the Item table. */
export default function ItemsArea() {
  const { estate, items, lists, interestsByItem, loading } = useAdminData();
  const [filterCategory, setFilterCategory] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [editing, setEditing] = useState<GalleryItem | null>(null);
  const [batchAdding, setBatchAdding] = useState(false);

  const categoryOptions = Object.entries(lists.categories).sort((a, b) => a[1].localeCompare(b[1]));

  const interestCount = (itemId: string) => interestsByItem.get(itemId)?.length ?? 0;
  const filteredItems = filterAdminItems(
    items,
    { search: searchQuery, categoryId: filterCategory },
    interestCount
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
        <Link
          to={addItemPath(estate.slug)}
          state={addItemLinkState}
          className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm hover:bg-purple-800 transition-colors"
        >
          Add Item
        </Link>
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
        <>
        {/* Phones (below md, matching the tab bar): one line per Item, no sideways scrolling. */}
        <ul className="md:hidden bg-white rounded-lg border divide-y overflow-hidden">
          {filteredItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => setEditing(item)}
                aria-label={`Edit ${item.title}`}
                className="w-full px-3 py-3 flex items-center gap-2 text-sm text-left cursor-pointer hover:bg-gray-50 focus-visible:-outline-offset-2"
              >
                <span className="font-mono text-xs text-gray-500 shrink-0">{item.number}</span>
                <span className="flex-1 min-w-0 truncate font-medium text-gray-900">{item.title}</span>
                <CountBadge count={interestCount(item.id)} />
                <span aria-hidden="true" className="text-gray-400">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
        {/* relative: keeps the absolutely positioned sr-only header inside the
            scroller; otherwise it overflows the page and mobile browsers widen
            the layout viewport, pushing fixed dialogs off screen (#38). */}
        <div className="hidden md:block relative bg-white rounded-lg border overflow-x-auto">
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
                      <CountBadge count={interestCount(item.id)} />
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
        </>
      )}
      {editing && (
        <ItemForm
          estateId={estate.id}
          lists={lists}
          item={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {batchAdding && <BatchAddForm estateId={estate.id} lists={lists} onClose={() => setBatchAdding(false)} />}
    </>
  );
}

/** An Item's Interest count. */
function CountBadge({ count }: { count: number }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
        count > 0 ? "bg-purple-100 text-purple-800" : "bg-gray-100 text-gray-500"
      }`}
    >
      {count}
    </span>
  );
}
