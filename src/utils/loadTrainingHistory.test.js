import { describe, expect, it, vi } from "vitest";
import { loadAllTrainingHistory } from "./loadTrainingHistory";

describe("loadAllTrainingHistory", () => {
  it("recorre más de 200 registros y deduplica las páginas", async () => {
    const recent = Array.from({ length: 200 }, (_, index) => ({ _id: `recent-${index}` }));
    const oldBest = { _id: "old-best", weightKg: 100 };
    const fetchPage = vi.fn()
      .mockResolvedValueOnce({ items: recent, hasMore: true, nextCursor: "older" })
      .mockResolvedValueOnce({ items: [recent[199], oldBest], hasMore: false });
    const result = await loadAllTrainingHistory(fetchPage, { athleteId: "a", progressScopeId: "scope" });
    expect(result).toHaveLength(201);
    expect(result).toContainEqual(oldBest);
    expect(fetchPage).toHaveBeenNthCalledWith(2, expect.objectContaining({
      athleteId: "a", progressScopeId: "scope", meta: true, cursor: "older",
    }));
  });

  it("pagina también las respuestas antiguas sin metadatos", async () => {
    const first = Array.from({ length: 200 }, (_, index) => ({ _id: `${index}` }));
    const fetchPage = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce([{ _id: "oldest" }]);
    expect(await loadAllTrainingHistory(fetchPage)).toHaveLength(201);
    expect(fetchPage).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 2 }));
  });

  it("no publica un historial parcial si falla una página", async () => {
    const fetchPage = vi.fn()
      .mockResolvedValueOnce({ items: [{ _id: "recent" }], hasMore: true, nextCursor: "older" })
      .mockRejectedValueOnce(new Error("Sin conexión"));
    await expect(loadAllTrainingHistory(fetchPage)).rejects.toThrow("Sin conexión");
  });

  it("interrumpe una paginación que repite el cursor", async () => {
    const fetchPage = vi.fn()
      .mockResolvedValueOnce({ items: [{ _id: "1" }], hasMore: true, nextCursor: "same" })
      .mockResolvedValueOnce({ items: [{ _id: "2" }], hasMore: true, nextCursor: "same" });
    await expect(loadAllTrainingHistory(fetchPage)).rejects.toThrow("repitió una página");
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });
});
