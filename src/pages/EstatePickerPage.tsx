import { Link } from "react-router-dom";
import { useMyEstates } from "../contexts/MyEstatesContext";
import Header from "../components/Header";
import { ErrorScreen, LoadingScreen, NoEstatesScreen } from "../components/Screens";

/** /estates — every Estate the person is a Member of. */
export default function EstatePickerPage() {
  const { estates, loading, error, refresh } = useMyEstates();
  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} onRetry={refresh} />;
  if (estates.length === 0) return <NoEstatesScreen />;

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <main className="max-w-xl mx-auto px-4 py-8">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Your Estates</h2>
        <ul className="bg-white border rounded-lg divide-y overflow-hidden">
          {estates.map((e) => (
            <li key={e.id}>
              <Link
                to={`/e/${e.slug}/`}
                className="flex items-center justify-between px-4 py-3 hover:bg-gray-50 focus-visible:-outline-offset-2"
              >
                <span className="font-medium text-gray-900">{e.name}</span>
                {e.role === "estateAdmin" && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-purple-100 text-purple-800">
                    Estate Admin
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
