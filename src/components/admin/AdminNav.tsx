import { NavLink } from "react-router-dom";
import { ADMIN_AREAS, adminAreaPath, type AdminArea } from "../../lib/adminAreas";

/**
 * Navigation between the Estate Admin areas.
 *
 * Phone/desktop boundary: Tailwind's `md` breakpoint (768px). Below it the
 * bottom tab bar shows; from it up, the sidebar. AdminLayout and anything
 * phone-only in the admin areas (e.g. a floating Add Item button) should use
 * the same breakpoint.
 */
export type AdminSummaries = Partial<Record<AdminArea, string>>;

interface NavProps {
  slug: string;
  /** One-line live summary under each area's name in the sidebar. */
  summaries?: AdminSummaries;
}

/** Desktop: sticky left sidebar. */
export function AdminSidebar({ slug, summaries = {} }: NavProps) {
  return (
    <aside className="hidden md:block md:w-60 md:shrink-0">
      <nav aria-label="Admin areas" className="sticky top-4 flex flex-col gap-2">
        {ADMIN_AREAS.map((area) => (
          <NavLink
            key={area.key}
            to={adminAreaPath(slug, area.key)}
            className={({ isActive }) =>
              `block rounded-lg px-3 py-2 ${
                isActive ? "bg-purple-700 text-white" : "bg-white border text-gray-800 hover:bg-purple-50"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className="text-sm font-medium">{area.label}</div>
                {summaries[area.key] && (
                  <div className={`text-xs ${isActive ? "text-purple-100" : "text-gray-500"}`}>
                    {summaries[area.key]}
                  </div>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

/** Phones: app-style tab bar fixed to the bottom of the screen. */
export function AdminTabBar({ slug }: NavProps) {
  return (
    <nav
      aria-label="Admin areas"
      className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
    >
      {ADMIN_AREAS.map((area) => (
        <NavLink
          key={area.key}
          to={adminAreaPath(slug, area.key)}
          className={({ isActive }) =>
            `py-2 flex flex-col items-center text-xs ${isActive ? "text-purple-700 font-semibold" : "text-gray-500"}`
          }
        >
          <span aria-hidden="true" className="text-xl">
            {area.icon}
          </span>
          {area.label}
        </NavLink>
      ))}
    </nav>
  );
}
