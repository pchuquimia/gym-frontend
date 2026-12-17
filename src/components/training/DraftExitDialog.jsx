import Modal from "../shared/Modal";
import Button from "../ui/button";

const title = "¿Guardar el borrador?";

export default function DraftExitDialog({
  children,
  error,
  onSave,
  saving = false,
  saveLabel = "Guardar como borrador",
  onDiscard,
  onContinue,
}) {
  return (
    <Modal
      portal
      size="small"
      title={saveLabel ? title : "¿Descartar los cambios?"}
      hideHeader
      onClose={() => !saving && onContinue()}
      overlayClassName="!z-[100] !bg-black/50 !backdrop-blur-none"
      dialogClassName="!max-w-none !rounded-t-[1.25rem] !bg-[color:var(--card)] sm:!max-w-sm sm:!rounded-[1.25rem]"
      contentClassName="!px-4 !pt-5 !pb-[max(1rem,env(safe-area-inset-bottom))] sm:!p-5"
    >
      <h3 className="text-lg font-semibold leading-tight tracking-[-0.025em] text-[color:var(--text)]">
        {saveLabel ? title : "¿Descartar los cambios?"}
      </h3>
      <p className="mt-1.5 text-sm leading-snug text-[color:var(--text-muted)]">{children}</p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[color:var(--danger)]">{error}</p>
      )}
      <div className="mt-4 grid gap-2">
        {saveLabel && <Button disabled={saving} type="button" onClick={onSave}>
          {saving ? "Guardando…" : saveLabel}
        </Button>}
        <Button type="button" disabled={saving} variant="outline" onClick={onContinue}>
          Seguir editando
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="!text-[color:var(--danger)]"
          disabled={saving}
          onClick={onDiscard}
        >
          Descartar cambios
        </Button>
      </div>
    </Modal>
  );
}
