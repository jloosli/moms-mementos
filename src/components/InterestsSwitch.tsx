import type { MyEstate } from "../lib/estates";
import { useSaveEstateSettings } from "../lib/useSaveEstateSettings";

/** The Estate's Interests open/closed switch, with a notice of what it means now. */
export default function InterestsSwitch({ estate }: { estate: MyEstate }) {
  const { save, saving, message } = useSaveEstateSettings(estate.id);

  function toggle() {
    const open = !estate.interestsOpen;
    save({ interestsOpen: open }, open ? "Interests are open." : "Interests are closed.");
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 rounded-lg border ${
        estate.interestsOpen ? "bg-amber-50 border-amber-200" : "bg-white"
      }`}
    >
      <div>
        <div className="text-sm font-medium text-gray-900">Interests are {estate.interestsOpen ? "open" : "closed"}</div>
        <div className="text-xs text-gray-600">
          {estate.interestsOpen
            ? "Members can still add or remove Interests. You can record Distribution anyway."
            : "Members can't add or remove Interests. You can still edit Items."}
        </div>
        {/* Always mounted, so screen readers announce the outcome. */}
        <div role="status" className={`text-xs mt-1 empty:hidden ${message?.kind === "error" ? "text-red-700" : "text-green-700"}`}>
          {message?.text}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={estate.interestsOpen}
        onClick={toggle}
        disabled={saving}
        className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer disabled:opacity-60 ${
          estate.interestsOpen
            ? "bg-amber-600 text-white hover:bg-amber-700"
            : "bg-green-700 text-white hover:bg-green-800"
        }`}
      >
        {estate.interestsOpen ? "Close Interests" : "Open Interests"}
      </button>
    </div>
  );
}
