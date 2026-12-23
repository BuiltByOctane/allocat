"use client";

import { Drawer } from "vaul";
import { useHaptic } from "@/lib/hooks/useHaptic";

interface ConfirmDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
}

export function ConfirmDrawer({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
}: ConfirmDrawerProps) {
  const haptic = useHaptic();

  return (
    <Drawer.Root repositionInputs={false} open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content
          aria-describedby={description ? "confirm-description" : undefined}
          className="sheet"
        >
          <div className="sheet-handle" aria-hidden />
          <div className="text-center pt-1 pb-5">
            <Drawer.Title className="sheet-title">{title}</Drawer.Title>
            {description && (
              <p id="confirm-description" className="sheet-text mt-2">
                {description}
              </p>
            )}
          </div>
          <div className="btn-stack">
            <button
              type="button"
              onClick={() => {
                haptic.heavy();
                onConfirm();
              }}
              className="btn btn--danger"
            >
              {confirmText}
            </button>
            <button
              type="button"
              onClick={() => {
                haptic.light();
                onClose();
              }}
              className="btn btn--gray"
            >
              {cancelText}
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
