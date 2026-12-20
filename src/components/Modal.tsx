import { useLayoutEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  /** ID of the heading that names the dialog. */
  labelledBy: string;
  /** Escape asks to close; ignore it (e.g. while saving) by not closing. */
  onClose: () => void;
  /** Where the panel sits: at the top (long forms), or centred from sm up. */
  align?: "top" | "center";
  panelClassName: string;
  children: ReactNode;
}

/**
 * A modal dialog on the native <dialog>: showModal() traps focus, makes the
 * page behind it inert and focuses the first control; Escape calls onClose;
 * focus goes back to whatever opened it once it unmounts.
 */
export default function Modal({ labelledBy, onClose, align = "center", panelClassName, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  // A layout effect, so the cleanup runs while the dialog is still in the page.
  useLayoutEffect(() => {
    const el = dialog.current!;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    el.showModal();
    return () => {
      if (el.open) el.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      // Escape is handled on keydown: cancelling it there stops the close
      // request, so the browser can't close the dialog behind React's back
      // (Chrome does on a repeated Escape if only `cancel` is prevented).
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-4 backdrop:bg-black/40"
    >
      <div className={`flex min-h-full justify-center items-start ${align === "center" ? "sm:items-center" : ""}`}>
        <div className={panelClassName}>{children}</div>
      </div>
    </dialog>
  );
}
