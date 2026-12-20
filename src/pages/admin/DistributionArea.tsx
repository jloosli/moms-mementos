import DistributionTable from "../../components/DistributionTable";
import InterestsSwitch from "../../components/InterestsSwitch";
import { useAdminData } from "./adminContext";

/**
 * /e/:slug/admin/distribution — the Interests open/closed switch, the
 * Interest stats, and Distribution (who wants what, Recipients, CSV export).
 */
export default function DistributionArea() {
  const { estate, items, lists, interests, interestsByItem, groups, people, loading } = useAdminData();
  const stats: [number, string][] = [
    [interests.length, "Total Interests"],
    [interestsByItem.size, "Items with Interest"],
    [new Set(interests.map((i) => i.uid)).size, "Active Members"],
  ];
  return (
    <>
      <h2 className="text-2xl font-bold text-gray-900 mb-4">Distribution</h2>
      <InterestsSwitch estate={estate} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {stats.map(([n, label]) => (
          <div key={label} className="bg-white rounded-lg border p-4 text-center">
            <div className="text-2xl font-bold text-purple-700">{loading ? "…" : n}</div>
            <div className="text-sm text-gray-500">{label}</div>
          </div>
        ))}
      </div>

      {/* Family Group columns need the member records: until they load (or if
          they fail) everyone would show under No Family Group. */}
      {people.error ? (
        <p className="text-sm text-red-600">Could not load the Members, so Distribution can't be shown: {people.error}</p>
      ) : loading || people.loading ? (
        <div className="text-center py-12 text-gray-500">Loading...</div>
      ) : (
        <DistributionTable estate={estate} items={items} lists={lists} interests={interests} groups={groups} members={people.members} />
      )}
    </>
  );
}
