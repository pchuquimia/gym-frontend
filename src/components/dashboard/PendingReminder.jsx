import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "../shared/Modal";
import { ArrowUpRight } from "lucide-react";
import "./pending-reminder.css";

export default function PendingReminder({ label, detail, images, title, children }) {
  const [open, setOpen] = useState(false);
  const opener = useRef(null);
  return createPortal(
    <>
      <div className="daily-tracking-reminder" role="status">
        <button
          type="button"
          ref={opener}
          className="daily-reminder"
          aria-haspopup="dialog"
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <span className="daily-reminder__stack" aria-hidden="true">
            {images}
          </span>
          <span className="daily-reminder__copy">
            <strong>{label}</strong>
            <small>{detail}</small>
          </span>
          <span className="daily-reminder__arrow">
            <ArrowUpRight size={19} aria-hidden="true" />
          </span>
        </button>
      </div>
      {open && (
        <Modal
          title={title}
          returnFocus={() => opener.current}
          dialogClassName="daily-pending-sheet"
          overlayClassName="daily-pending-overlay"
          mobilePage
          size="small"
          onClose={() => setOpen(false)}
        >
          {children(() => setOpen(false))}
        </Modal>
      )}
    </>,
    document.body,
  );
}
