import { describe, expect, it } from "vitest";
import { BORDER, drawCup, drawFrame, GROUND, MARGIN, TIER_COLORS, TROPHY_FRAMES } from "../src/game/trophyFrames.ts";
import { tierNames, viewTrophies } from "../src/text/fr.ts";
import { GameSession } from "../src/core/session.ts";

describe("annonce d'un succès", () => {
  const { state } = GameSession.create(1);

  it("nomme le palier et montre le bonus gagné", () => {
    const [view, ...others] = viewTrophies(state, [{ achievement: "centenary", tier: 1 }]);
    expect(others).toEqual([]);
    expect(view).toMatchObject({ tier: 1, title: "Succès bronze" });
    expect(view!.bonus).toMatch(/^\+0,2.% de recettes$/);
  });

  it("donne la médaille d'or à un succès sans palier", () => {
    expect(viewTrophies(state, [{ achievement: "firstSplash", tier: 1 }])[0]).toMatchObject({ tier: 3, title: "Succès", name: "Premier plouf" });
  });

  it("réunit plus de deux paliers en une annonce", () => {
    const reached = [1, 2, 3, 4].map((tier) => ({ achievement: "centenary" as const, tier }));
    const views = viewTrophies(state, reached);
    expect(views).toHaveLength(1);
    expect(views[0]!.tier).toBe(4);
    expect(views[0]!.bonus).toMatch(/^\+0,8.% de recettes$/);
  });
});

describe("bordures des succès", () => {
  it("ont une couleur par palier", () => expect(TIER_COLORS).toHaveLength(tierNames.length));

  it.each(TROPHY_FRAMES)("%s entoure le texte à toutes les tailles", (frame) => {
    for (const [width, height] of [[150, 70], [186, 81], [176, 96]] as const) {
      const pixels = drawFrame(frame, TIER_COLORS[2]!, width, height);
      const middle = Math.floor(height / 2);
      for (let deep = 1; deep < BORDER - 1; deep++) {
        expect(pixels.at(MARGIN + deep, middle)).not.toBeNull();
        expect(pixels.at(width - 1 - MARGIN - deep, middle)).not.toBeNull();
      }
      expect(pixels.at(Math.floor(width / 2), middle)).toBe(GROUND);
    }
  });

  it("dessinent la coupe entière", () => expect(drawCup(TIER_COLORS[0]!).width).toBe(20));
});
