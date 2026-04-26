export interface Config {
  token: string;
  graphVersion: string;
  defaultAccountId?: string;
  cacheTtlSeconds: number;
}

const DEFAULT_GRAPH_VERSION = "v23.0";
const DEFAULT_CACHE_TTL_SECONDS = 300;

function readEnv(name: string): string | undefined {
  const raw = process.env[name];
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const read = (name: string) => {
    const raw = env[name];
    if (raw === undefined) return undefined;
    const trimmed = raw.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  };

  const token = read("META_ADS_TOKEN");
  if (!token) {
    throw new Error(
      "META_ADS_TOKEN is not set. Paste your Meta System User token into the MCP server env config."
    );
  }

  const graphVersion = read("META_GRAPH_API_VERSION") ?? DEFAULT_GRAPH_VERSION;
  const defaultAccountId = read("META_ADS_DEFAULT_ACCOUNT_ID");
  const ttlRaw = read("META_ADS_CACHE_TTL_SECONDS");
  let cacheTtlSeconds = DEFAULT_CACHE_TTL_SECONDS;

  if (ttlRaw !== undefined) {
    const parsed = Number(ttlRaw);
    if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) {
      throw new Error(
        `META_ADS_CACHE_TTL_SECONDS must be a non-negative integer; got "${ttlRaw}".`
      );
    }
    cacheTtlSeconds = parsed;
  }

  return {
    token,
    graphVersion,
    defaultAccountId,
    cacheTtlSeconds
  };
}

export function readOptionalEnv(name: string): string | undefined {
  return readEnv(name);
}

