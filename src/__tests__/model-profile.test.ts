import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_PROFILES,
  MODEL_TEMPLATES,
  activeModelOf,
  modelLabelOf,
  type ModelProfile,
} from "../types";

const profile = MODEL_TEMPLATES[0];

describe("model profile helpers", () => {
  it("activeModelOf returns the selected model id", () => {
    expect(activeModelOf(profile)).toBe("gpt-4o-mini");
  });

  it("activeModelOf falls back to the first model when the selection is stale", () => {
    const p: ModelProfile = { ...profile, activeModelId: "missing" };
    expect(activeModelOf(p)).toBe("gpt-4o-mini");
  });

  it("modelLabelOf prefers the label, then the model id", () => {
    expect(modelLabelOf({ id: "a", model: "gpt-4o", label: "主力" })).toBe("主力");
    expect(modelLabelOf({ id: "a", model: "gpt-4o" })).toBe("gpt-4o");
    expect(modelLabelOf(undefined)).toBe("");
  });

  it("defaults ship empty; templates ship a runnable model selection", () => {
    expect(DEFAULT_MODEL_PROFILES).toHaveLength(0);
    for (const t of MODEL_TEMPLATES) {
      expect(t.models.length).toBeGreaterThan(0);
      expect(t.models.some((m) => m.id === t.activeModelId)).toBe(true);
    }
  });
});
