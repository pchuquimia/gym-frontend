import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ImagePlus,
  LoaderCircle,
  PenLine,
  ScanLine,
} from "lucide-react";

export default function MealScanner({
  busy,
  preview,
  onScan,
  onManual,
  mode,
  onMode,
  onBarcode,
}) {
  const [code, setCode] = useState("");
  const barcode = mode === "barcode";
  const video = useRef(null);
  const [camera, setCamera] = useState("starting");
  useEffect(() => {
    if (busy || (barcode && !window.BarcodeDetector)) return;
    let stopped = false;
    let stream;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1600 },
          },
          audio: false,
        });
        if (stopped) return stop();
        video.current.srcObject = stream;
        await video.current.play();
        if (!stopped) setCamera("live");
      } catch {
        stop();
        if (!stopped) setCamera("fallback");
      }
    }
    start();
    return () => {
      stopped = true;
      stop();
    };
  }, [busy, barcode]);
  useEffect(() => {
    if (!barcode || camera !== "live" || !window.BarcodeDetector) return;
    let detector;
    try {
      detector = new window.BarcodeDetector({
        formats: ["ean_13", "ean_8", "upc_a", "upc_e"],
      });
    } catch {
      return;
    }
    let stopped = false;
    let timer;
    async function detect() {
      if (stopped) return;
      try {
        const codes = await detector.detect(video.current);
        const value = codes.find((item) =>
          /^(?:\d{8}|\d{12,14})$/.test(item.rawValue),
        )?.rawValue;
        if (!stopped && value) return onBarcode(value);
      } catch {
        /* A frame may be unavailable while switching cameras. */
      }
      if (!stopped) timer = setTimeout(detect, 300);
    }
    detect();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [barcode, camera, onBarcode]);
  function capture() {
    const source = video.current;
    if (!source?.videoWidth) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      1280 / Math.max(source.videoWidth, source.videoHeight),
    );
    canvas.width = Math.round(source.videoWidth * scale);
    canvas.height = Math.round(source.videoHeight * scale);
    canvas
      .getContext("2d")
      .drawImage(source, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (file) => {
        if (!video.current) return;
        if (file) onScan(file);
        else setCamera("fallback");
      },
      "image/jpeg",
      0.95,
    );
  }
  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onScan(file);
  };
  return (
    <>
      {!busy && (
        <div className="meal-entry-actions">
          <button
            type="button"
            aria-pressed={!barcode}
            onClick={() => onMode("photo")}
          >
            Comida
          </button>
          <button
            type="button"
            aria-pressed={barcode}
            onClick={() => onMode("barcode")}
          >
            Código de barras
          </button>
        </div>
      )}
      {(!barcode || window.BarcodeDetector) && (
        <div className="meal-scanner">
          <video
            ref={video}
            muted
            playsInline
            hidden={busy || camera !== "live"}
          />
          {busy && preview && <img src={preview} alt="Tu plato" />}
          {!busy && camera !== "live" && (
            <ScanLine size={54} strokeWidth={1.4} />
          )}
          <span>
            {busy
              ? "Analizando tu plato…"
              : camera === "live"
                ? barcode
                  ? "Encuadra el código de barras"
                  : "Encuadra el plato completo"
                : "Escáner de comidas"}
          </span>
        </div>
      )}
      {barcode ? (
        <form
          className="barcode-input"
          onSubmit={(e) => {
            e.preventDefault();
            onBarcode(code);
          }}
        >
          <input
            required
            inputMode="numeric"
            pattern="(?:[0-9]{8}|[0-9]{12,14})"
            maxLength={14}
            aria-label="Número del código"
            placeholder="Número del código"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
          <button type="submit">Buscar</button>
        </form>
      ) : busy ? (
        <p role="status">
          <LoaderCircle className="animate-spin" size={19} /> Calculando
          porciones y macros…
        </p>
      ) : (
        <>
          <p className="meal-scanner-hint">
            Al tomar o elegir una foto, se enviará a OpenAI para estimar los
            alimentos y las porciones.
          </p>
          <div className="meal-scanner-controls">
            <button
              type="button"
              aria-label="Registrar manualmente"
              onClick={onManual}
            >
              <PenLine size={22} />
              Manual
            </button>
            {camera === "live" ? (
              <button
                type="button"
                className="meal-shutter"
                aria-label="Tomar foto"
                onClick={capture}
              />
            ) : (
              <label className="meal-shutter">
                <Camera size={23} />
                <input
                  className="sr-only"
                  type="file"
                  aria-label="Tomar foto"
                  accept="image/*"
                  capture="environment"
                  onChange={choose}
                />
              </label>
            )}
            <label>
              <ImagePlus size={22} />
              Galería
              <input
                className="sr-only"
                type="file"
                aria-label="Elegir de la galería"
                accept="image/*"
                onChange={choose}
              />
            </label>
          </div>
        </>
      )}
    </>
  );
}
