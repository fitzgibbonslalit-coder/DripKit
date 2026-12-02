import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

interface ModalDialogProps {
  labelledBy?: string;
  ariaLabel?: string;
  maxWidthClass?: string;
  topAligned?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Native Top-Layer HTML `<dialog>` wrapper (Modern Web Guidance `dialog` compliant):
 * - Opens via `showModal()` for browser-native focus containment, inert background, and Esc handling.
 * - Uses progressive `closedby="any"` plus pointer-bounds light-dismiss fallback so drag-selections
 *   ending on the backdrop never accidentally close the dialog.
 * - Resets `dialog.returnValue = ''` on close.
 */
export function ModalDialog({
  labelledBy,
  ariaLabel,
  maxWidthClass = 'max-w-2xl',
  topAligned = false,
  onClose,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (!dlg.open) {
      try {
        dlg.showModal();
      } catch {
        // already open
      }
    }
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = '';
      onCloseRef.current();
    };
    dlg.addEventListener('close', handleClose);

    // Light-dismiss fallback where `HTMLDialogElement.prototype.closedBy` is unavailable (e.g. WebKitGTK)
    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dlg.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dlg.close();
        }
        pressedOutside = false;
      };
      dlg.addEventListener('pointerdown', onDown);
      dlg.addEventListener('pointerup', onUp);
      cleanupFallback = () => {
        dlg.removeEventListener('pointerdown', onDown);
        dlg.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dlg.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-label={!labelledBy ? ariaLabel : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
      style={topAligned ? { marginTop: '9vh' } : undefined}
      className={`w-full ${maxWidthClass} rounded-2xl overflow-visible outline-none animate-modal-in`}
    >
      {children}
    </dialog>
  );
}
