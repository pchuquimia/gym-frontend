import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, X } from "lucide-react";
import { useState } from "react";

export default function NutritionDialog({
  title,
  description,
  onClose,
  journal = false,
  children,
}) {
  const [returnFocus] = useState(() => document.activeElement);
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="nutrition-dialog-overlay" />
        <Dialog.Content
          className={
            journal ? "nutrition-dialog food-journal" : "nutrition-dialog"
          }
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnFocus?.isConnected) returnFocus.focus();
          }}
        >
          <header className="nutrition-dialog-header">
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description>{description}</Dialog.Description>
            </div>
            <Dialog.Close
              className="nutrition-icon-button"
              aria-label={journal ? "Volver" : "Cerrar"}
            >
              {journal ? <ArrowLeft size={23} /> : <X size={21} />}
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
