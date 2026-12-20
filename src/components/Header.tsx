import { useEffect, useId, useRef, useState } from "react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuArea = useRef<HTMLDivElement>(null);

  // While the small-screen menu is open, Escape or a press outside it closes it.
  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    }
    function onPointerDown(e: PointerEvent) {
      if (!menuArea.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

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
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link to="/" className="text-lg sm:text-xl font-bold hover:text-purple-200 transition-colors whitespace-nowrap">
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
        {/* Wide screens: the actions sit in the row. */}
        <div className="hidden lg:flex items-center gap-4">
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
          <span className="text-sm text-purple-200 truncate max-w-48">{user?.displayName || user?.email}</span>
          <button
            onClick={logout}
            className="text-sm bg-purple-800 hover:bg-purple-900 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
        {/* Small screens: the actions fold into a menu. */}
        <div ref={menuArea} className="relative lg:hidden shrink-0">
          <button
            ref={menuButton}
            type="button"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((open) => !open)}
            className="p-2 -mr-2 rounded hover:bg-purple-600 cursor-pointer"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
          <div
            id={menuId}
            hidden={!menuOpen}
            className="absolute right-0 top-full mt-2 z-50 w-56 rounded-lg bg-white text-gray-800 shadow-lg ring-1 ring-black/10 py-1"
          >
            <p className="px-4 py-2 text-xs text-gray-500 truncate border-b border-gray-100">{user?.displayName || user?.email}</p>
            {estate?.role === "estateAdmin" && (
              <Link
                to={`/e/${estate.slug}/admin`}
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-2.5 text-sm hover:bg-purple-50"
              >
                Admin
              </Link>
            )}
            {estate && (
              <button
                onClick={() => {
                  setMenuOpen(false);
                  onLeave();
                }}
                disabled={leaving}
                className="block w-full text-left px-4 py-2.5 text-sm hover:bg-purple-50 cursor-pointer disabled:opacity-50"
              >
                Leave this Estate
              </button>
            )}
            <button
              onClick={logout}
              className="block w-full text-left px-4 py-2.5 text-sm hover:bg-purple-50 cursor-pointer border-t border-gray-100"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
