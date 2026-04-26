import { describe, expect, it } from "vitest";
import {
  DisambiguationError,
  GraphError,
  InvalidTokenError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ValidationError,
  mapGraphError
} from "../src/errors.js";

describe("mapGraphError", () => {
  it("maps token errors", () => {
    expect(mapGraphError({ code: 190 }, 401)).toBeInstanceOf(InvalidTokenError);
    expect(mapGraphError({ code: 102 }, 400)).toBeInstanceOf(InvalidTokenError);
  });

  it("maps permission errors", () => {
    expect(mapGraphError({ code: 200 }, 403)).toBeInstanceOf(PermissionError);
    expect(mapGraphError({ code: 10 }, 403)).toBeInstanceOf(PermissionError);
  });

  it("maps rate limits", () => {
    for (const code of [4, 17, 32, 613]) {
      expect(mapGraphError({ code }, 429)).toBeInstanceOf(RateLimitError);
    }
    expect(mapGraphError({ code: 999 }, 429)).toBeInstanceOf(RateLimitError);
  });

  it("maps not found", () => {
    const error = mapGraphError({ code: 100, error_subcode: 33 }, 400, "c1");
    expect(error).toBeInstanceOf(NotFoundError);
    expect(error.message).toContain("c1");
  });

  it("keeps unknown graph errors diagnosable", () => {
    const error = mapGraphError({ code: 1487390, message: "Duplicate ad" }, 400);
    expect(error).toBeInstanceOf(GraphError);
    expect(error.message).toContain("1487390");
    expect(error.message).toContain("Duplicate ad");
  });
});

describe("typed payloads", () => {
  it("DisambiguationError carries account options", () => {
    const error = new DisambiguationError({
      message: "Pick account",
      options: [
        { id: "act_1", name: "A", currency: "VND", timezone_name: "Asia/Ho_Chi_Minh", account_status: 1 }
      ]
    });
    expect(error.data.code).toBe("disambiguation_required");
    expect(error.data.param).toBe("account_id");
    expect(error.data.options[0].currency).toBe("VND");
  });

  it("ValidationError carries valid_values", () => {
    const error = new ValidationError({
      param: "date_preset",
      message: "bad",
      valid_values: ["today", "last_7d"]
    });
    expect(error.data).toEqual({
      code: "invalid_param",
      param: "date_preset",
      message: "bad",
      valid_values: ["today", "last_7d"]
    });
  });
});

