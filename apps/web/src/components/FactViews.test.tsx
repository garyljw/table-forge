import type { ClassDetailResponse, SpeciesDetailResponse } from "@table-forge/shared";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SRD_DOCUMENT } from "../test-fixtures.js";
import { ClassView } from "./ClassView.js";
import { SpeciesView } from "./OptionViews.js";

afterEach(cleanup);

const document = { ...SRD_DOCUMENT, licenses: [...SRD_DOCUMENT.licenses] };
const classDetail = (facts?: ClassDetailResponse["data"]["facts"], parentClass: ClassDetailResponse["data"]["parentClass"] = null): ClassDetailResponse => ({
  data: {
    id: "zz_mystic", documentKey: "zz-book", dmOnly: false, name: "Mystic", parentClass, hitDice: "D8", casterType: null, description: "", hitPoints: null,
    savingThrows: ["Wisdom"], primaryAbilities: [], proficiencies: null, startingEquipment: null, features: [], table: [], ...(facts ? { facts } : {}),
  },
  document,
  subclasses: [],
});
const speciesDetail = (facts?: SpeciesDetailResponse["data"]["facts"]): SpeciesDetailResponse => ({
  data: { id: "zz_gnorf", documentKey: "zz-book", dmOnly: false, name: "Gnorf", parentSpecies: null, description: "", traits: [], ...(facts ? { facts } : {}) },
  document,
  subspecies: [],
});
const source = { featureId: null, name: "Spellcasting" };

describe("ClassView facts", () => {
  it("shows facts and the abilities relied on", () => {
    render(<ClassView detail={classDetail([{ kind: "spellcastingAbility", ability: "wisdom", level: 1, source }, { kind: "spellcastingAbility", ability: "charisma", level: 9, source }])} />);
    expect(screen.getByText("Abilities this class relies on")).toBeTruthy();
    expect(screen.getByText("Facts (levels 1–3)")).toBeTruthy();
    expect(screen.getAllByText(/Spellcasting uses Wisdom/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Spellcasting uses Charisma/)).toBeNull();
  });
  it("shows no ability analysis for a subclass", () => {
    render(<ClassView detail={classDetail([{ kind: "spellcastingAbility", ability: "wisdom", level: 3, source }], { id: "zz_mystic", name: "Mystic" })} />);
    expect(screen.queryByText("Abilities this class relies on")).toBeNull();
    expect(screen.getByText("Facts (levels 1–3)")).toBeTruthy();
  });
  it("shows nothing extra without facts", () => {
    render(<ClassView detail={classDetail()} />);
    expect(screen.queryByText(/Facts \(levels/)).toBeNull();
    expect(screen.queryByText("Abilities this class relies on")).toBeNull();
  });
});

describe("SpeciesView facts", () => {
  it("lists ability score increases", () => {
    render(<SpeciesView detail={speciesDetail([{ kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: { featureId: null, name: "Ability Score Increase" } }])} />);
    expect(screen.getByText("Ability score increases")).toBeTruthy();
    expect(screen.getByText(/\+2 Strength/)).toBeTruthy();
  });
  it("shows nothing extra without facts", () => {
    render(<SpeciesView detail={speciesDetail()} />);
    expect(screen.queryByText("Ability score increases")).toBeNull();
  });
});
