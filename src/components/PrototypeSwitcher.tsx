// PROTOTYPE: throwaway variant switcher for UI prototypes. Never ships (hidden in production builds).
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

export default function PrototypeSwitcher({ variants, bottomClass = "bottom-4" }: { variants: { key: string; name: string }[]; bottomClass?: string }) {
  const [params, setParams] = useSearchParams();
  const current = params.get("variant") ?? variants[0].key;
  const idx = Math.max(0, variants.findIndex((v) => v.key === current));

  function go(delta: number) {
    const next = variants[(idx + delta + variants.length) % variants.length];
    const p = new URLSearchParams(params);
    p.set("variant", next.key);
    setParams(p, { replace: true });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (import.meta.env.PROD) return null;
  return (
    <div className={`fixed ${bottomClass} left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 rounded-full bg-black text-yellow-300 px-4 py-2 shadow-2xl text-sm font-mono`}>
      <button onClick={() => go(-1)} className="cursor-pointer px-1">◀</button>
      <span>PROTOTYPE {variants[idx].key} ({variants[idx].name})</span>
      <button onClick={() => go(1)} className="cursor-pointer px-1">▶</button>
    </div>
  );
}
