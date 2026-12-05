import * as Dialog from "@radix-ui/react-dialog";
import Button from "../ui/button";

export default function TrainingRemovalConfirmation({
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  onConfirm,
  onCancel,
  returnFocus,
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[150] bg-[color:var(--overlay)]" />
        <Dialog.Content
          className="fixed inset-x-0 bottom-0 z-[151] mx-auto max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-modal border border-[color:var(--border)] bg-[color:var(--card)] px-5 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom))] text-[color:var(--text)] shadow-overlay sm:top-1/2 sm:bottom-auto sm:w-[calc(100%-2rem)] sm:max-w-[22rem] sm:-translate-y-1/2 sm:rounded-modal sm:p-5"
          onCloseAutoFocus={(event) => {
            const target = returnFocus?.();
            if (!target?.isConnected) return;
            event.preventDefault();
            target.focus({ preventScroll: true });
          }}
        >
          <Dialog.Title className="text-xl font-semibold leading-snug tracking-tight">
            {title}
          </Dialog.Title>
          <Dialog.Description className="mt-2 whitespace-pre-line text-sm leading-5 text-[color:var(--text-muted)]">
            {description}
          </Dialog.Description>
          <div className="mt-5 flex flex-wrap gap-2">
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" className="flex-auto">
                {cancelLabel}
              </Button>
            </Dialog.Close>
            <Button
              type="button"
              variant="destructive"
              className="flex-auto shadow-none dark:text-[#171717]"
              onClick={onConfirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
