import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  addPhoto: vi.fn(),
  getPhotos: vi.fn(),
  getPhotoContent: vi.fn(),
  computePhotoAlignment: vi.fn(),
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    updateAccount: vi.fn(),
    user: { id: "athlete-1", role: "Cliente" },
  }),
}));

vi.mock("../context/TrainingContext", () => ({
  useTrainingData: () => ({
    addPhoto: mocks.addPhoto,
    updatePhoto: vi.fn(),
    deletePhoto: vi.fn(),
    dataOwnerId: "",
    trainings: [
      {
        id: "training-1",
        date: "2026-09-12",
        routineName: "Tren superior",
      },
    ],
  }),
}));

vi.mock("../services/api", () => ({
  api: {
    getPhotos: mocks.getPhotos,
    getPhotoContent: mocks.getPhotoContent,
  },
}));

vi.mock("../utils/photoAlignment", () => ({
  computePhotoAlignment: mocks.computePhotoAlignment,
}));

import PhotosLibrary from "./PhotosLibrary";

const renderLibrary = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PhotosLibrary onNavigate={vi.fn()} />
    </QueryClientProvider>,
  );
};

describe("PhotosLibrary", () => {
  it("abre la carga al llegar desde la tarea de fotos incluso con StrictMode", async () => {
    sessionStorage.setItem("rirfit_photo_capture_intent", "1");
    render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <PhotosLibrary onNavigate={vi.fn()} />
        </QueryClientProvider>
      </StrictMode>,
    );
    expect(await screen.findByRole("dialog", { name: "Añadir foto" })).toBeVisible();
    expect(sessionStorage.getItem("rirfit_photo_capture_intent")).toBeNull();
  });
  beforeEach(() => {
    mocks.addPhoto.mockReset().mockResolvedValue({ id: "photo-1" });
    mocks.getPhotos.mockReset().mockResolvedValue({
      items: [],
      page: 1,
      limit: 12,
      total: 0,
    });
    mocks.getPhotoContent.mockReset().mockImplementation(async () =>
      new Blob(["photo"], { type: "image/png" }));
    mocks.computePhotoAlignment.mockReset().mockResolvedValue({
      scale: 1,
      offsetXPercent: 0,
      offsetYPercent: 0,
      method: "none",
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:photo-preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
  });

  it("revisa la imagen antes de guardarla e infiere el contexto por la sesión", async () => {
    const user = userEvent.setup();
    renderLibrary();

    await user.click(
      screen.getByRole("button", { name: "Añadir foto de progreso" }),
    );

    const file = new File(["photo"], "progreso.png", { type: "image/png" });
    const galleryInput = document.querySelectorAll('input[type="file"]')[1];
    fireEvent.change(galleryInput, { target: { files: [file] } });

    expect(mocks.addPhoto).not.toHaveBeenCalled();
    expect(
      await screen.findByAltText("Vista previa de la foto seleccionada"),
    ).toHaveAttribute("src", "blob:photo-preview");

    await user.click(screen.getByRole("button", { name: /Añadir detalles/ }));
    await user.selectOptions(
      screen.getByLabelText("Vincular a una sesión"),
      "training-1",
    );
    await user.click(screen.getByRole("button", { name: "Guardar foto" }));

    await waitFor(() => expect(mocks.addPhoto).toHaveBeenCalledTimes(1));
    expect(mocks.addPhoto).toHaveBeenCalledWith(
      expect.objectContaining({
        file,
        sessionId: "training-1",
        type: "gym",
        view: "front",
        visibility: "private",
      }),
    );
  });

  it("separa las fotos por recuperar sin ocupar tarjetas de imagen", async () => {
    mocks.getPhotos.mockResolvedValue({
      items: [
        {
          _id: "missing-1",
          date: "2026-09-10",
          label: "Frontal inicial",
          type: "home",
          view: "front",
          contentStatus: "missing",
        },
        {
          _id: "missing-2",
          date: "2026-09-11",
          label: "Lateral inicial",
          type: "home",
          view: "side",
          contentStatus: "missing",
        },
      ],
      page: 1,
      limit: 12,
      total: 2,
    });

    renderLibrary();

    expect(await screen.findByText("Fotos por recuperar")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Recuperar foto Frontal inicial" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Abrir foto: Frontal inicial/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Contexto")).not.toBeInTheDocument();
  });

  it("mantiene la carga hasta recibir ambas imágenes y terminar su alineación", async () => {
    let finishAlignment;
    mocks.computePhotoAlignment.mockImplementation(() =>
      new Promise((resolve) => { finishAlignment = resolve; }));
    mocks.getPhotos.mockResolvedValue({
      items: [
        { _id: "before", date: "2026-01-01", type: "home", view: "front", contentUrl: "/before" },
        { _id: "after", date: "2026-02-01", type: "home", view: "front", contentUrl: "/after" },
      ],
      page: 1,
      limit: 12,
      total: 2,
    });

    const user = userEvent.setup();
    renderLibrary();
    await user.click(screen.getByRole("tab", { name: "Comparar" }));
    await user.click(await screen.findByRole("button", { name: /Seleccionar foto: Progreso personal, 01 de enero/ }));
    await user.click(screen.getByRole("button", { name: /Seleccionar foto: Progreso personal, 01 de febrero/ }));

    expect(screen.getByRole("dialog", { name: "Antes y después" })).toBeVisible();
    expect(screen.getByRole("status", { name: /Emparejando fotos/ })).toBeVisible();
    await waitFor(() => expect(mocks.computePhotoAlignment).toHaveBeenCalledTimes(1));
    const beforeImage = await screen.findByAltText(/Antes: Progreso personal/);
    const afterImage = await screen.findByAltText(/Después: Progreso personal/);
    fireEvent.load(beforeImage);
    fireEvent.load(afterImage);
    expect(screen.getByText("Emparejando fotos...")).toBeVisible();
    expect(screen.getByRole("slider", { name: /Deslizar comparación/ })).toBeDisabled();

    await act(async () => finishAlignment({ scale: 1, offsetXPercent: 0, offsetYPercent: 0, method: "pose" }));
    await waitFor(() => expect(screen.queryByText("Emparejando fotos...")).not.toBeInTheDocument());
    expect(screen.getByRole("slider", { name: /Deslizar comparación/ })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Ajustar encuadre" }));
    fireEvent.change(screen.getByRole("slider", { name: "Ajustar ancho de la foto anterior" }), {
      target: { value: "110" },
    });
    expect(beforeImage.style.transform).toContain("scale(1.1, 1)");
    await user.click(screen.getByRole("button", { name: "Restablecer ajuste" }));
    expect(beforeImage.style.transform).toContain("scale(1, 1)");
    await user.click(screen.getByRole("button", { name: "Volver", exact: true }));
    expect(screen.queryByRole("dialog", { name: "Antes y después" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Seleccionar foto: Progreso personal, 01 de enero/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("agrupa las fotos por mes y permite recorrerlas y comparar desde el visor", async () => {
    mocks.getPhotos.mockResolvedValue({
      items: [
        { _id: "new", date: "2026-10-02", type: "home", view: "front", label: "Octubre" },
        { _id: "older", date: "2026-09-15", type: "home", view: "front", label: "Septiembre" },
        { _id: "side", date: "2026-09-01", type: "home", view: "side", label: "Lateral" },
      ],
      page: 1,
      limit: 12,
      total: 3,
    });

    const user = userEvent.setup();
    renderLibrary();
    expect(await screen.findByRole("heading", { name: /octubre de 2026/i })).toBeVisible();
    expect(screen.getByRole("heading", { name: /septiembre de 2026/i })).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Abrir foto: Octubre/ }));
    expect(screen.getByRole("button", { name: "Foto anterior" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Foto siguiente" }));
    expect(screen.getByRole("dialog", { name: /Septiembre/ })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Comparar", exact: true }));
    expect(screen.getByRole("button", { name: /Seleccionar foto: Septiembre/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Seleccionar foto: Lateral/ })).toBeDisabled();
  });
});
