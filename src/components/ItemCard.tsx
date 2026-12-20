import { useState, type MouseEvent as ReactMouseEvent } from "react";
import type { GalleryItem } from "../lib/gallery";

interface ItemCardProps {
  item: GalleryItem;
  categoryName: string;
  locationName: string;
  isInterested: boolean;
  interestsOpen: boolean;
  onToggleInterest: (itemId: string) => void;
  /** Shown to Estate Admins: opens the Item form. */
  onEdit?: (item: GalleryItem) => void;
  /** The Distribution result ("Given to the ___ Family Group", "Shared", "Not given"), if any. */
  distributionLabel?: string | null;
}

const categoryColors: Record<string, string> = {
  Art: "bg-purple-100 text-purple-800",
  Pictures: "bg-blue-100 text-blue-800",
  Decor: "bg-green-100 text-green-800",
  Furniture: "bg-amber-100 text-amber-800",
  Electronics: "bg-gray-100 text-gray-800",
  Kitchen: "bg-red-100 text-red-800",
  Books: "bg-indigo-100 text-indigo-800",
  Other: "bg-slate-100 text-slate-800",
};

export default function ItemCard({
  item,
  categoryName,
  locationName,
  isInterested,
  interestsOpen,
  onToggleInterest,
  onEdit,
  distributionLabel,
}: ItemCardProps) {
  const colorClass = categoryColors[categoryName] || categoryColors.Other;
  const images = item.photos.map((p) => p.url);
  const hasMultiple = images.length > 1;
  const [selectedIndex, setCurrentIndex] = useState(0);
  // Photos can change under the card (an Estate Admin removed some): keep the index in range.
  const currentIndex = Math.min(selectedIndex, Math.max(images.length - 1, 0));

  function prev(e: ReactMouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    setCurrentIndex(currentIndex === 0 ? images.length - 1 : currentIndex - 1);
  }
  function next(e: ReactMouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    setCurrentIndex(currentIndex === images.length - 1 ? 0 : currentIndex + 1);
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden flex flex-col">
      <div className="aspect-square bg-gray-100 overflow-hidden relative group">
        {images.length > 0 ? (
          <>
            <img
              src={images[currentIndex]}
              alt={item.title}
              className="w-full h-full object-cover"
              loading="lazy"
            />
            {hasMultiple && (
              <>
                {/* Left arrow */}
                <button
                  onClick={prev}
                  className="absolute left-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/30 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity cursor-pointer focus:outline-none focus:ring-2 focus:ring-white"
                  aria-label="Previous image"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                  </svg>
                </button>
                {/* Right arrow */}
                <button
                  onClick={next}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/30 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-opacity cursor-pointer focus:outline-none focus:ring-2 focus:ring-white"
                  aria-label="Next image"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </button>
                {/* Dot indicators */}
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                  {images.map((_, i) => (
                    <button
                      key={i}
                      onClick={(e) => { e.stopPropagation(); setCurrentIndex(i); }}
                      aria-label={`Go to image ${i + 1} of ${images.length}`}
                      aria-current={i === currentIndex ? "true" : undefined}
                      className={`w-1.5 h-1.5 rounded-full transition-colors cursor-pointer ${
                        i === currentIndex ? "bg-white" : "bg-white/50"
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            No Image
          </div>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <div className="flex items-start gap-2 mb-2">
          <h3 className="font-medium text-gray-900 text-sm line-clamp-2 flex-1">
            <span className="text-gray-500 font-normal mr-1">#{item.number}</span>
            {item.title}
          </h3>
          {onEdit && (
            <button
              onClick={() => onEdit(item)}
              className="text-xs text-purple-700 hover:underline cursor-pointer"
              aria-label={`Edit #${item.number} ${item.title}`}
            >
              Edit
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {categoryName && (
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${colorClass}`}
            >
              {categoryName}
            </span>
          )}
          {distributionLabel && (
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                item.distribution.status === "given" ? "bg-emerald-100 text-emerald-800" : "bg-gray-200 text-gray-700"
              }`}
            >
              {distributionLabel}
            </span>
          )}
          {locationName && (
            <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-sky-100 text-sky-800">
              {locationName}
            </span>
          )}
        </div>
        <button
          onClick={() => onToggleInterest(item.id)}
          disabled={!interestsOpen}
          aria-pressed={isInterested}
          className={`mt-auto w-full flex items-center justify-center gap-2 py-2 rounded-lg border text-sm font-medium transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
            isInterested
              ? "bg-red-50 border-red-200 text-red-700 hover:bg-red-100"
              : "bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100"
          }`}
        >
          <svg
            className="w-4 h-4"
            fill={isInterested ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
            />
          </svg>
          I'm interested
        </button>
      </div>
    </div>
  );
}
