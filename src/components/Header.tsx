import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useMyEstates } from "../contexts/MyEstatesContext";
import { withLiveEstate, type MyEstate } from "../lib/estates";
import { db } from "../lib/firebase";
import { leaveEstate } from "../lib/memberCalls";
import { countMyInterests } from "../lib/memberData";
import { leaveConfirmation } from "../lib/members";

const ALL_ESTATES = "__all__";

export default function Header({ estate }: { estate?: MyEstate }) {
  const { user, logout } = useAuth();
  const { estates: myEstates, refresh } = useMyEstates();
  const estates = withLiveEstate(myEstates, estate);
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);

  async function onLeave() {
    if (!estate || !user) return;
    setLeaving(true);
    try {
      const count = await countMyInterests({ db, estateId: estate.id }, user.uid);
      if (!window.confirm(leaveConfirmation(estate.name, count))) return;
      await leaveEstate(estate.id);
      await refresh();
      navigate("/", { replace: true });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not leave the Estate.");
    } finally {
      setLeaving(false);
    }
  }

  return (
    <header className="bg-purple-700 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="text-xl font-bold hover:text-purple-200 transition-colors whitespace-nowrap">
            Mom's Mementos
          </Link>
          {estate &&
            (estates.length > 1 ? (
              <select
                aria-label="Switch Estate"
                value={estate.slug}
                onChange={(e) =>
                  navigate(e.target.value === ALL_ESTATES ? "/estates" : `/e/${e.target.value}/`)
                }
                className="bg-purple-800 text-white text-sm rounded px-2 py-1.5 border border-purple-500 min-w-0 cursor-pointer"
              >
                {estates.map((e) => (
                  <option key={e.id} value={e.slug}>
                    {e.name}
                  </option>
                ))}
                <option value={ALL_ESTATES}>All my Estates</option>
              </select>
            ) : (
              <Link to={`/e/${estate.slug}/`} className="text-sm text-purple-100 hover:text-white truncate">
                {estate.name}
              </Link>
            ))}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 ml-auto">
          {estate?.role === "estateAdmin" && (
            <Link
              to={`/e/${estate.slug}/admin`}
              className="text-sm bg-purple-600 hover:bg-purple-500 px-3 py-1.5 rounded transition-colors"
            >
              Admin
            </Link>
          )}
          {estate && (
            <button
              onClick={onLeave}
              disabled={leaving}
              className="text-sm text-purple-200 hover:text-white underline cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Leave this Estate
            </button>
          )}
          <span className="text-sm text-purple-200 hidden sm:inline">
            {user?.displayName || user?.email}
          </span>
          <button
            onClick={logout}
            className="text-sm bg-purple-800 hover:bg-purple-900 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
      </div>
    </header>
  );
}
