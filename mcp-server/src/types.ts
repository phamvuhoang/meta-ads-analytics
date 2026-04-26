export type JsonSchema = {
  type: string;
  properties?: Record<string, unknown>;
  required?: readonly string[];
  additionalProperties?: boolean;
  [key: string]: unknown;
};

export interface ToolDefinition<TParams = Record<string, unknown>, TResult = unknown> {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  handler(params: TParams): Promise<TResult>;
}

export interface PageEnvelope<T> {
  data?: T[];
  paging?: {
    cursors?: {
      before?: string;
      after?: string;
    };
    next?: string;
  };
}

export type StatusFilter = "ACTIVE" | "PAUSED" | "ALL";

