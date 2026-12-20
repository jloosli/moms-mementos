/** A tappable pill chip (Category/Location pickers, phone Distribution chips). */
export const PILL_CHIP = "shrink-0 px-3 py-2 rounded-full text-sm border cursor-pointer disabled:opacity-50";

/** A pill chip that is picked (pressed) or not. */
export function pillChipClass(pressed: boolean): string {
  return `${PILL_CHIP} ${pressed ? "bg-purple-700 text-white border-purple-700" : "bg-white text-gray-800 border-gray-300"}`;
}
