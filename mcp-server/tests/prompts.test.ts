import { describe, expect, it } from "vitest";
import { PROMPTS, findPrompt } from "../src/prompts/index.js";

describe("prompts", () => {
  it("registers the five slash commands", () => {
    expect(PROMPTS.map((prompt) => prompt.name).sort()).toEqual([
      "ab-comparison",
      "budget-pacing",
      "campaign-autopsy",
      "daily-summary",
      "weekly-report"
    ]);
  });

  it("has Vietnamese descriptions and useful prompt bodies", () => {
    for (const prompt of PROMPTS) {
      expect(prompt.description).toMatch(/[àáâãèéêìíòóôõùúýĂăĐđưƠơ]/);
      expect(prompt.build({}).length).toBeGreaterThan(100);
    }
  });

  it("weekly report includes account and recommendation guidance", () => {
    const body = findPrompt("weekly-report")!.build({ account_id: "act_1" });
    expect(body).toContain("act_1");
    expect(body).toMatch(/recommendations/i);
  });

  it("budget pacing covers CBO and lifetime budgets", () => {
    const body = findPrompt("budget-pacing")!.build({});
    expect(body).toMatch(/CBO/);
    expect(body).toMatch(/lifetime/i);
  });
});

