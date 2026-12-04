import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_PROFILES,
  activeModelOf,
  modelLabelOf,
  type ModelProfile,
} from "../types";

describe("model profile helpers", () => {
  it("activeModelOf returns the selected model id", () => {
    const p = DEFAULT_MODEL_PROFILES[0];
    expect(activeModelOf(p)).toBe("gpt-4o-mini");
  });

  it("activeModelOf falls back to the first model when the selection is stale", () => {
    const p: ModelProfile = {
      ...DEFAULT_MODEL_PROFILES[0],
      activeModelId: "missing",
    };
    expect(activeModelOf(p)).toBe("gpt-4o-mini");
  });

  it("modelLabelOf prefers the label, then the model id", () => {
    expect(modelLabelOf({ id: "a", model: "gpt-4o", label: "主力" })).toBe("主力");
    expect(modelLabelOf({ id: "a", model: "gpt-4o" })).toBe("gpt-4o");
    expect(modelLabelOf(undefined)).toBe("");
  });

  it("default profiles ship with at least one model each", () => {
    for (const p of DEFAULT_MODEL_PROFILES) {
      expect(p.models.length).toBeGreaterThan(0);
      expect(p.models.some((m) => m.id === p.activeModelId)).toBe(true);
    }
  });
});
