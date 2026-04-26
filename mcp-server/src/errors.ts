export interface MetaGraphErrorBody {
  code?: number;
  error_subcode?: number;
  message?: string;
  type?: string;
  fbtrace_id?: string;
}

export interface ErrorData {
  code: string;
  [key: string]: unknown;
}

export class MetaAdsError extends Error {
  readonly data?: ErrorData;

  constructor(message: string, data?: ErrorData) {
    super(message);
    this.data = data;
  }
}

const INVALID_TOKEN_MESSAGE =
  "Token không còn hợp lệ — vui lòng liên hệ IT để tạo lại.";
const PERMISSION_MESSAGE =
  "Token không có quyền `ads_read` trên entity này. Vui lòng liên hệ IT để cấp lại quyền System User.";
const RATE_LIMIT_MESSAGE =
  "Meta đang giới hạn truy cập — vui lòng thử lại sau vài phút.";

export class InvalidTokenError extends MetaAdsError {
  constructor() {
    super(INVALID_TOKEN_MESSAGE, { code: "invalid_token" });
    this.name = "InvalidTokenError";
  }
}

export class PermissionError extends MetaAdsError {
  constructor() {
    super(PERMISSION_MESSAGE, { code: "permission_denied" });
    this.name = "PermissionError";
  }
}

export class RateLimitError extends MetaAdsError {
  constructor(public readonly retryAfterSeconds?: number) {
    super(RATE_LIMIT_MESSAGE, {
      code: "rate_limited",
      retry_after_seconds: retryAfterSeconds
    });
    this.name = "RateLimitError";
  }
}

export class NotFoundError extends MetaAdsError {
  constructor(id: string) {
    super(`Không tìm thấy entity \`${id}\` hoặc không có quyền truy cập.`, {
      code: "not_found",
      id
    });
    this.name = "NotFoundError";
  }
}

export interface DisambiguationOption {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
  account_status: number;
}

export class DisambiguationError extends MetaAdsError {
  readonly data: {
    code: "disambiguation_required";
    param: "account_id";
    message: string;
    options: DisambiguationOption[];
  };

  constructor(input: { message: string; options: DisambiguationOption[] }) {
    super(input.message);
    this.name = "DisambiguationError";
    this.data = {
      code: "disambiguation_required",
      param: "account_id",
      message: input.message,
      options: input.options
    };
  }
}

export class ValidationError extends MetaAdsError {
  readonly data: {
    code: "invalid_param";
    param: string;
    message: string;
    valid_values?: string[];
  };

  constructor(input: { param: string; message: string; valid_values?: readonly string[] }) {
    super(input.message);
    this.name = "ValidationError";
    this.data = {
      code: "invalid_param",
      param: input.param,
      message: input.message,
      valid_values: input.valid_values ? [...input.valid_values] : undefined
    };
  }
}

export class GraphError extends MetaAdsError {
  constructor(body: MetaGraphErrorBody, httpStatus?: number) {
    const parts: string[] = [];
    if (httpStatus !== undefined) parts.push(`http=${httpStatus}`);
    if (body.code !== undefined) parts.push(`code=${body.code}`);
    if (body.error_subcode !== undefined) parts.push(`subcode=${body.error_subcode}`);
    if (body.message) parts.push(body.message);
    if (body.fbtrace_id) parts.push(`fbtrace_id=${body.fbtrace_id}`);
    super(`Meta Graph error: ${parts.join(" | ") || "unknown error"}`, {
      code: "graph_error",
      http_status: httpStatus,
      graph_code: body.code,
      graph_subcode: body.error_subcode,
      fbtrace_id: body.fbtrace_id
    });
    this.name = "GraphError";
  }
}

const RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);

export function mapGraphError(body: MetaGraphErrorBody, httpStatus?: number, entityId = "entity"): Error {
  const code = body.code;
  if (code === 190 || code === 102) return new InvalidTokenError();
  if (code === 200 || code === 10) return new PermissionError();
  if (code !== undefined && RATE_LIMIT_CODES.has(code)) return new RateLimitError();
  if (httpStatus === 429) return new RateLimitError();
  if (code === 100 && body.error_subcode === 33) return new NotFoundError(entityId);
  return new GraphError(body, httpStatus);
}

export function serializeToolError(error: unknown): { error: string; message: string; data?: ErrorData } {
  if (error instanceof MetaAdsError) {
    return { error: error.name, message: error.message, data: error.data };
  }
  if (error instanceof Error) {
    return { error: error.name || "Error", message: error.message };
  }
  return { error: "Error", message: String(error) };
}
