import { useState } from "react";
import { api } from "../../services/api";
import { MANUAL_SIGN_IN_PATH } from "../../services/authSession";
import { toast } from "../../utils/toast";
import Modal from "../shared/Modal";
import Button from "../ui/button";

export default function AdminTestAccount() {
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  const run = async (operation, successMessage) => {
    setBusy(true);
    setError("");
    try {
      const result = await operation();
      setAccount(result.account);
      setPassword(result.password || "");
      setShowPassword(false);
      setConfirm("");
      if (successMessage) toast.success(successMessage);
    } catch (failure) {
      setError(failure.message || "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (busy) return;
    setOpen(false);
    setAccount(null);
    setPassword("");
    setShowPassword(false);
    setConfirm("");
  };

  const copy = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`Copiaste ${label}`);
    } catch {
      toast.error("Selecciona el texto para copiarlo manualmente.");
    }
  };

  const resetting = confirm === "reset";
  return (
    <>
      <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => {
        setOpen(true);
        void run(api.getAdminTestAccount);
      }}>
        Cuenta de prueba
      </Button>
      {open && (
        <Modal portal size="small" title="Cuenta de prueba" onClose={close}>
          <div className="space-y-4">
            {confirm ? (
              <section className="space-y-3" aria-labelledby="test-account-confirm-title">
                <h4 id="test-account-confirm-title" className="text-base font-semibold">
                  {resetting ? "¿Reiniciar la cuenta de prueba?" : "¿Generar otra contraseña?"}
                </h4>
                <p className="text-sm leading-relaxed text-[color:var(--text-muted)]">
                  {resetting
                    ? "Se borrarán el perfil, las rutinas y el historial de prueba. Recibirás una cuenta nueva y las sesiones anteriores se cerrarán."
                    : "La contraseña anterior dejará de funcionar y se cerrarán sus sesiones. Los datos de prueba se conservan."}
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" disabled={busy} onClick={() => { setConfirm(""); setError(""); }}>Volver</Button>
                  <Button
                    variant={resetting ? "destructive" : "default"}
                    disabled={busy}
                    onClick={() => void run(
                      () => resetting ? api.resetAdminTestAccount(account.id) : api.rotateAdminTestAccountAccess(account.id),
                      resetting ? "Cuenta de prueba reiniciada" : "Contraseña de prueba actualizada",
                    )}
                  >
                    {busy ? "Guardando…" : resetting ? "Reiniciar cuenta" : "Generar contraseña"}
                  </Button>
                </div>
              </section>
            ) : account ? (
              <>
                <div>
                  <p className="text-sm leading-relaxed text-[color:var(--text-muted)]">Pega el enlace en una ventana privada e inicia sesión con estos datos para mantener abierta la administración.</p>
                  <button type="button" className="min-h-11 text-sm font-semibold underline underline-offset-4" onClick={() => copy(new URL(MANUAL_SIGN_IN_PATH, window.location.origin).href, "el enlace")}>
                    Copiar enlace de inicio de sesión
                  </button>
                </div>
                <div className="space-y-3 rounded-xl border border-[color:var(--border)] p-3">
                  <div className="grid gap-1">
                    <label className="text-xs font-semibold" htmlFor="admin-test-email">Correo de acceso</label>
                    <div className="flex gap-2">
                      <input id="admin-test-email" readOnly value={account.email} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-2 text-sm" onFocus={(event) => event.target.select()} />
                      <Button variant="outline" aria-label="Copiar correo" onClick={() => copy(account.email, "el correo")}>Copiar</Button>
                    </div>
                  </div>
                  {password && (
                    <div className="grid gap-1">
                      <label className="text-xs font-semibold" htmlFor="admin-test-password">Contraseña generada</label>
                      <div className="flex gap-2">
                        <input id="admin-test-password" type={showPassword ? "text" : "password"} readOnly value={password} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-2 text-sm" onFocus={(event) => event.target.select()} />
                        <Button variant="outline" aria-label="Copiar contraseña" onClick={() => copy(password, "la contraseña")}>Copiar</Button>
                      </div>
                      <button type="button" className="min-h-11 w-fit text-sm font-medium" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}</button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" disabled={busy} onClick={() => { setConfirm("access"); setError(""); }}>Generar contraseña</Button>
                  <Button variant="outline" disabled={busy} onClick={() => { setConfirm("reset"); setError(""); }}>Reiniciar cuenta</Button>
                </div>
              </>
            ) : !error ? (
              <>
                <p className="text-sm leading-relaxed text-[color:var(--text-muted)]">Crea un atleta de prueba y recorre su configuración inicial sin pasar por el registro.</p>
                <Button disabled={busy} onClick={() => void run(api.createAdminTestAccount, "Cuenta de prueba creada")}>{busy ? "Cargando…" : "Crear cuenta de prueba"}</Button>
              </>
            ) : null}
            {error && (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>
                <Button variant="outline" disabled={busy} onClick={() => void run(api.getAdminTestAccount)}>Actualizar panel</Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
