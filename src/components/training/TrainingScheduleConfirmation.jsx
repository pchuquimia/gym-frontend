import * as Dialog from "@radix-ui/react-dialog";
import Button from "../ui/button";

const dateFormatter = new Intl.DateTimeFormat("es-BO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return dateFormatter.format(date).replace(",", "");
};

export default function TrainingScheduleConfirmation({
  actualDate,
  advancesCycle = false,
  confirmLabel,
  onConfirm,
  onCancel,
  returnFocus,
}) {
  const actual = formatDate(actualDate);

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
            Cambiar día de entrenamiento
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-5 text-[color:var(--text-muted)]">
            {actual ? (
              <>
                Se registrará el{" "}
                <time
                  dateTime={actualDate}
                  className="font-semibold text-[color:var(--text)]"
                >
                  {actual}
                </time>
                .
              </>
            ) : (
              "Se usará la fecha de la sesión."
            )}
            {advancesCycle &&
              " Al guardar, el ciclo avanzará al siguiente bloque."}
          </Dialog.Description>
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-2">
            <Dialog.Close asChild>
              <Button type="button" variant="ghost">
                Volver
              </Button>
            </Dialog.Close>
            <Button type="button" className="shadow-none" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
