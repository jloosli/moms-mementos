import { Link, useLocation } from "react-router-dom";
import { addItemLinkState, addItemPath, showsAddItemButton } from "../../lib/addItemFlow";

/**
 * Phones only (below `md`, like the tab bar): a floating "+" over every admin
 * area, just above the bottom tab bar, opening the Add Item flow. It pushes a
 * history entry marked as opened in-app, so Save & done or Back in the flow return to the area it was
 * tapped on (see leaveAddItem). Hidden on desktop and inside the flow.
 */
export function AddItemFab({ slug }: { slug: string }) {
  const { pathname } = useLocation();
  if (!showsAddItemButton(slug, pathname)) return null;
  return (
    <Link
      to={addItemPath(slug)}
      state={addItemLinkState}
      aria-label="Add Item"
      // bottom: the tab bar's height (~3.75rem) plus a gap, above the safe area.
      className="md:hidden fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 w-14 h-14 rounded-full bg-purple-700 text-white text-3xl leading-none flex items-center justify-center shadow-lg hover:bg-purple-800 active:bg-purple-900"
    >
      <span aria-hidden="true">+</span>
    </Link>
  );
}
