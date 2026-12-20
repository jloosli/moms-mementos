import { useLayoutEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  /** ID of the heading that names the dialog. */
  labelledBy: string;
  /** Escape (or a platform close request, like Android's Back) closes. */
  onClose: () => void;
  /** While true (e.g. saving), the dialog can't be closed from outside the form. */
  busy?: boolean;
  /** Where the panel sits: at the top (long forms), centred from sm up, or a bottom sheet. */
  align?: "top" | "center" | "bottom";
  panelClassName: string;
  children: ReactNode;
}

/**
 * A modal dialog on the native <dialog>: showModal() traps focus, makes the
 * page behind it inert and focuses the first control; Escape calls onClose;
 * focus goes back to whatever opened it once it unmounts.
 */
export default function Modal({ labelledBy, onClose, busy = false, align = "center", panelClassName, children }: ModalProps) {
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
      // While busy, closedby="none" stops every native close request (Escape,
      // Android Back), which a browser may otherwise force after one was
      // cancelled, hiding the dialog behind React's back.
      closedby={busy ? "none" : "closerequest"}
      // Escape is handled on keydown, where cancelling it stops the close
      // request. Escape that ends text composition (IME) only cancels that.
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        if (!busy) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className={`fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent backdrop:bg-black/40 ${
        align === "bottom" ? "p-0" : "p-4"
      }`}
    >
      <div
        className={`flex min-h-full justify-center ${
          align === "bottom" ? "items-end" : align === "center" ? "items-start sm:items-center" : "items-start"
        }`}
      >
        <div className={panelClassName}>{children}</div>
      </div>
    </dialog>
  );
}
