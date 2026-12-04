import { describe, expect, it } from "vitest";
import {
  getEffectiveWeightKg,
  getTrainingWeightField,
  getWeightBasisLabel,
  inferWeightConfig,
} from "./weightConfig";

describe("weightConfig", () => {
  it.each([
    [
      { weightBasis: "per_side", barWeightKg: 20 },
      "Peso por lado",
      "Solo discos de un lado · Barra de 20 kg",
    ],
    [
      { weightBasis: "per_implement", equipment: ["Mancuernas"] },
      "Peso por mancuerna",
      "Ingresa el peso de una unidad",
    ],
    [
      { weightBasis: "additional" },
      "Lastre",
      "Ingresa 0 si entrenas sin lastre",
    ],
    [
      { weightBasis: "assistance" },
      "Asistencia",
      "Usa el valor de asistencia de la máquina",
    ],
  ])("describe qué carga ingresar para %o", (exercise, label, hint) => {
    expect(getTrainingWeightField(exercise)).toEqual({ label, hint });
  });
  it("mantiene la barra como peso total por defecto", () => {
    expect(
      inferWeightConfig({ name: "Press de banca", equipment: ["Barra"] }),
    ).toMatchObject({ weightBasis: "total" });
  });

  it("infiere dos implementos para mancuernas bilaterales", () => {
    expect(
      inferWeightConfig({
        name: "Press con mancuernas",
        equipment: ["Mancuernas"],
        movementMode: "bilateral",
      }),
    ).toMatchObject({ weightBasis: "per_implement", implementCount: 2 });
  });

  it("calcula carga efectiva por lado incluyendo la barra", () => {
    expect(
      getEffectiveWeightKg(10, {
        weightBasis: "per_side",
        barWeightKg: 20,
      }),
    ).toBe(40);
  });

  it("mantiene intacto el significado de registros históricos", () => {
    expect(getEffectiveWeightKg(40, { weightBasis: "legacy" })).toBe(40);
  });

  it("describe una prensa sin peso base como discos por lado", () => {
    expect(
      getWeightBasisLabel({ weightBasis: "per_side", barWeightKg: 0 }),
    ).toBe("Discos por lado");
  });

  it("respeta la configuración persistida en el catálogo", () => {
    expect(
      inferWeightConfig({
        equipment: ["Mancuernas"],
        weightConfig: {
          basis: "per_implement",
          implementCount: 1,
        },
      }),
    ).toMatchObject({ weightBasis: "per_implement", implementCount: 1 });
  });

  it("clasifica el peso corporal como carga adicional", () => {
    expect(
      inferWeightConfig({
        equipment: ["Peso corporal"],
        loadType: "bodyweight",
      }),
    ).toMatchObject({ weightBasis: "additional" });
  });
});
