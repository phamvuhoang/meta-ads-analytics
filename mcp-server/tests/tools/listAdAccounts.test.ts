import { describe, expect, it, vi } from "vitest";
import { createListAdAccountsTool } from "../../src/tools/listAdAccounts.js";

describe("list_ad_accounts", () => {
  it("calls /me/adaccounts and shapes amount_spent by currency", async () => {
    const client = {
      fetch: vi.fn().mockResolvedValue({
        data: [
          {
            id: "act_1",
            name: "VN",
            currency: "VND",
            timezone_name: "Asia/Ho_Chi_Minh",
            account_status: 1,
            amount_spent: "250000"
          },
          {
            id: "act_2",
            name: "US",
            currency: "USD",
            timezone_name: "America/Los_Angeles",
            account_status: 1,
            amount_spent: "4200"
          }
        ]
      })
    };
    const result = await createListAdAccountsTool(client as any).handler({});
    expect(client.fetch).toHaveBeenCalledWith({
      path: "me/adaccounts",
      params: { fields: "id,name,currency,timezone_name,account_status,amount_spent" }
    });
    expect(result[0].amount_spent).toBe(250000);
    expect(result[1].amount_spent).toBe(42);
  });
});

