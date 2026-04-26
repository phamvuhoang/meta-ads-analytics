import type { GraphClient } from "../graph.js";
import { DisambiguationError, ValidationError } from "../errors.js";
import type { PageEnvelope, StatusFilter } from "../types.js";
import type { AdAccount } from "./listAdAccounts.js";

export interface ToolConfig {
  defaultAccountId?: string;
}

export const STATUS_VALUES = ["ACTIVE", "PAUSED", "ALL"] as const;

export function validateLimit(limit: number | undefined): number {
  if (limit === undefined) return 25;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ValidationError({
      param: "limit",
      message: "limit must be an integer between 1 and 100"
    });
  }
  return limit;
}

export function validateStatus(status: StatusFilter | undefined): void {
  if (status !== undefined && !STATUS_VALUES.includes(status)) {
    throw new ValidationError({
      param: "status",
      message: `status must be one of: ${STATUS_VALUES.join(", ")}`,
      valid_values: STATUS_VALUES
    });
  }
}

export function statusParam(status: StatusFilter | undefined): string | undefined {
  validateStatus(status);
  return status && status !== "ALL" ? JSON.stringify([status]) : undefined;
}

export function nextCursor<T>(envelope: PageEnvelope<T>): string | undefined {
  return envelope.paging?.cursors?.after;
}

export async function resolveAccountId(
  client: GraphClient,
  config: ToolConfig,
  provided?: string
): Promise<string> {
  if (provided) return provided;
  if (config.defaultAccountId) return config.defaultAccountId;

  const accounts = await listAccessibleAccounts(client);
  if (accounts.length === 1) return accounts[0].id;
  if (accounts.length === 0) {
    throw new ValidationError({
      param: "account_id",
      message: "No ad accounts are accessible to this token"
    });
  }

  throw new DisambiguationError({
    message: "Multiple ad accounts are accessible. Please specify account_id.",
    options: accounts.map((account) => ({
      id: account.id,
      name: account.name,
      currency: account.currency,
      timezone_name: account.timezone_name,
      account_status: account.account_status
    }))
  });
}

export async function listAccessibleAccounts(client: GraphClient): Promise<AdAccount[]> {
  const response = await client.fetch<PageEnvelope<AdAccount>>({
    path: "me/adaccounts",
    params: { fields: "id,name,currency,timezone_name,account_status,amount_spent" }
  });
  return response.data ?? [];
}

export async function getAccountCurrency(client: GraphClient, accountId: string): Promise<string> {
  const response = await client.fetch<{ currency?: string }>({
    path: normalizeAccountId(accountId),
    params: { fields: "currency" }
  });
  return response.currency ?? "USD";
}

export async function getCurrencyForCampaign(client: GraphClient, campaignId: string): Promise<string> {
  const response = await client.fetch<{ account_id?: string }>({
    path: campaignId,
    params: { fields: "account_id" }
  });
  if (!response.account_id) return "USD";
  return getAccountCurrency(client, normalizeAccountId(response.account_id));
}

export function normalizeAccountId(accountId: string): string {
  return accountId.startsWith("act_") ? accountId : `act_${accountId}`;
}

export function withOptional<T extends Record<string, unknown>>(
  object: T,
  key: string,
  value: unknown
): T {
  if (value !== undefined && value !== null && value !== "") {
    (object as Record<string, unknown>)[key] = value;
  }
  return object;
}
