import { useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";

export default function ModalSurface({
  children,
  title,
  describedBy,
  onClose,
  overlayClassName,
  initialFocus,
  returnFocus,
  ariaHidden,
  dismissOnOutside = false,
}) {
  const opener = useRef(null);

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose?.()}>
      <Dialog.Overlay className={overlayClassName}>
        <Dialog.Content
          asChild
          aria-label={title}
          aria-modal="true"
          aria-hidden={ariaHidden || undefined}
          aria-describedby={describedBy}
          onOpenAutoFocus={(event) => {
            opener.current = document.activeElement;
            const dialog = event.currentTarget;
            const target =
              initialFocus?.() ||
              dialog.querySelector("[data-dialog-autofocus]") ||
              dialog;
            event.preventDefault();
            (target.isConnected ? target : dialog).focus({
              preventScroll: true,
            });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = returnFocus?.() || opener.current;
            if (target?.isConnected) target.focus({ preventScroll: true });
          }}
          onInteractOutside={(event) => {
            if (!dismissOnOutside) event.preventDefault();
          }}
        >
          {children}
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Root>
  );
}
