import type { GraphClient } from "../graph.js";
import { convertBudget } from "../shaping.js";
import type { PageEnvelope, ToolDefinition } from "../types.js";

export interface RawAdAccount {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
  account_status: number;
  amount_spent?: string | number | null;
}

export interface AdAccount {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
  account_status: number;
  amount_spent: number | null;
}

const FIELDS = "id,name,currency,timezone_name,account_status,amount_spent";

export function createListAdAccountsTool(client: GraphClient): ToolDefinition<Record<string, never>, AdAccount[]> {
  return {
    name: "list_ad_accounts",
    description:
      "List all Meta ad accounts accessible to this token, including currency and timezone.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    },
    async handler() {
      const response = await client.fetch<PageEnvelope<RawAdAccount>>({
        path: "me/adaccounts",
        params: { fields: FIELDS }
      });
      return (response.data ?? []).map(shapeAccount);
    }
  };
}

export function shapeAccount(account: RawAdAccount): AdAccount {
  return {
    id: account.id,
    name: account.name,
    currency: account.currency,
    timezone_name: account.timezone_name,
    account_status: account.account_status,
    amount_spent: convertBudget(account.amount_spent, account.currency)
  };
}

