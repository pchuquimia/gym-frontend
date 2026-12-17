import { describe, expect, it } from "vitest";
import {
  canSeeNavItem,
  coachSections,
  managedClientSections,
  sections,
  navLinks,
} from "./navConfig";

const visibleFor = (role, assignedTrainerId) =>
  sections
    .map((section) => ({
      heading: section.heading,
      ids: section.items
        .filter((item) => canSeeNavItem(item, { role, assignedTrainerId }))
        .map((item) => item.id),
    }))
    .filter((section) => section.ids.length);

describe("configuracion del menu lateral", () => {
  it("permite abrir Mensajes desde el menú de ambos tipos de atleta", () => {
    expect(navLinks.find((item) => item.id === "coach_messages").roles).toEqual(
      expect.arrayContaining(["Cliente", "Admin", "Entrenador"]),
    );
    expect(
      visibleFor("Cliente", "coach").flatMap((section) => section.ids),
    ).toContain("coach_messages");
    expect(
      managedClientSections.flatMap((section) =>
        section.items
          .filter((item) =>
            canSeeNavItem(item, {
              role: "Cliente",
              assignedTrainerId: "coach",
            }),
          )
          .map((item) => item.id),
      ),
    ).toContain("coach_messages");
  });
  it("oculta Mensajes sin vínculo en ambos menús del atleta", () => {
    for (const menu of [sections, managedClientSections]) {
      expect(
        menu
          .flatMap(({ items }) => items)
          .filter((item) => canSeeNavItem(item, { role: "Cliente" }))
          .map((item) => item.id),
      ).not.toContain("coach_messages");
    }
  });
  it("muestra primero la navegacion personal y despues las herramientas elevadas", () => {
    const adminSections = visibleFor("Admin");

    expect(adminSections.map((section) => section.heading)).toEqual([
      "Entrenamiento",
      "Progreso",
      "Historial",
      "Cuenta",
      "Coach",
      "Administracion",
    ]);
    expect(adminSections.at(-2).ids).toEqual([
      "trainer",
      "coach_athletes",
      "coach_plans",
      "coach_messages",
    ]);
    expect(adminSections.at(-1).ids).toEqual([
      "coach_admin",
      "editor_historial",
      "imagenes_ejercicios",
    ]);
  });

  it("no expone bloques de coach o administracion al usuario normal", () => {
    expect(visibleFor("Cliente").map((section) => section.heading)).toEqual([
      "Entrenamiento",
      "Progreso",
      "Historial",
      "Cuenta",
    ]);
  });

  it("separa el inicio del coach de su cartera de alumnos", () => {
    expect(coachSections[0].items.map((item) => item.id)).toEqual([
      "trainer",
      "coach_athletes",
      "coach_messages",
    ]);
  });
});
