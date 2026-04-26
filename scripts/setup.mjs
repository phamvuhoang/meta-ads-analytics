#!/usr/bin/env node
import { execSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { homedir, platform } from "node:os";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(__dirname, "..");
export const MCP_SERVER_DIR = join(PROJECT_ROOT, "mcp-server");
export const DIST_ENTRY = join(MCP_SERVER_DIR, "dist", "index.js");
export const SKILL_SRC = join(PROJECT_ROOT, "SKILL.md");

function log(message = "") {
  stdout.write(`${message}\n`);
}

function die(message) {
  stdout.write(`\nERROR: ${message}\n`);
  process.exit(1);
}

function checkNode() {
  const major = Number(process.versions.node.split(".")[0]);
  if (!Number.isInteger(major) || major < 20) {
    die(`Node 20+ required. Current version: ${process.versions.node}`);
  }
  log(`✓ Node ${process.versions.node}`);
}

function buildServer() {
  log("→ Installing dependencies and building MCP server...");
  const hasLock = existsSync(join(MCP_SERVER_DIR, "package-lock.json"));
  execSync(hasLock ? "npm ci" : "npm install", { cwd: MCP_SERVER_DIR, stdio: "inherit" });
  execSync("npm run build", { cwd: MCP_SERVER_DIR, stdio: "inherit" });
  if (!existsSync(DIST_ENTRY)) die(`Build did not produce ${DIST_ENTRY}`);
  log(`✓ Built ${DIST_ENTRY}`);
}

async function ask(question, { secret = false } = {}) {
  if (secret && stdin.isTTY && typeof stdin.setRawMode === "function") {
    return readSecret(question);
  }
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

function readSecret(question) {
  return new Promise((resolveSecret) => {
    let value = "";
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (char) => {
      if (char === "\r" || char === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off("data", onData);
        stdout.write("\n");
        resolveSecret(value.trim());
        return;
      }
      if (char === "\u0003") {
        stdin.setRawMode(false);
        process.exit(130);
      }
      if (char === "\u007f" || char === "\b") {
        value = value.slice(0, -1);
        return;
      }
      value += char;
    };
    stdin.on("data", onData);
  });
}

export async function fetchGraph(path, token, params = {}) {
  const url = new URL(`https://graph.facebook.com/v23.0/${path}`);
  url.searchParams.set("access_token", token);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Graph ${path} failed: ${JSON.stringify(body.error ?? body)}`);
  }
  return body;
}

export function buildServerConfig({ distEntry, token, defaultAccountId }) {
  const env = {
    META_ADS_TOKEN: token,
    META_GRAPH_API_VERSION: "v23.0"
  };
  if (defaultAccountId) env.META_ADS_DEFAULT_ACCOUNT_ID = defaultAccountId;
  return { command: "node", args: [distEntry], env };
}

export function claudeDesktopConfigPath() {
  if (platform() === "darwin") {
    return join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
  }
  if (platform() === "win32" && process.env.APPDATA) {
    return join(process.env.APPDATA, "Claude", "claude_desktop_config.json");
  }
  if (platform() === "linux") {
    return join(homedir(), ".config", "Claude", "claude_desktop_config.json");
  }
  return null;
}

export function mergeMcpConfig(existing, serverConfig, name = "meta-ads-analytics") {
  const next = { ...(existing ?? {}) };
  next.mcpServers = { ...(next.mcpServers ?? {}) };
  next.mcpServers[name] = serverConfig;
  return next;
}

export function writeClaudeDesktopConfig(path, serverConfig) {
  if (!path || !existsSync(dirname(path))) return false;
  let existing = {};
  if (existsSync(path)) {
    try {
      existing = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      existing = {};
    }
  }
  writeFileSync(path, JSON.stringify(mergeMcpConfig(existing, serverConfig), null, 2) + "\n");
  return true;
}

export function registerWithClaudeCode(serverConfig) {
  // Claude Code reads user-scope MCP servers from ~/.claude.json, NOT ~/.claude/settings.json.
  // The `claude mcp add-json` CLI is the supported way to write that file.
  const result = spawnSync(
    "claude",
    ["mcp", "add-json", "-s", "user", "meta-ads-analytics", JSON.stringify(serverConfig)],
    { encoding: "utf8" }
  );
  if (result.error) {
    throw new Error(
      `'claude' CLI not found on PATH. Install Claude Code first, or run manually:\n` +
      `  claude mcp add-json -s user meta-ads-analytics '${JSON.stringify(serverConfig)}'`
    );
  }
  if (result.status !== 0) {
    throw new Error(`claude mcp add-json failed (exit ${result.status}):\n${result.stderr || result.stdout}`);
  }
  return (result.stdout || "").trim();
}

export function installSkill() {
  const destination = join(homedir(), ".claude", "skills", "meta-ads-analytics", "SKILL.md");
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(SKILL_SRC, destination);
  return destination;
}

export async function smokeTest(distEntry, token, defaultAccountId) {
  const messages = [
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "meta-ads-analytics-setup", version: "0.1.0" }
      }
    },
    { jsonrpc: "2.0", method: "notifications/initialized", params: {} },
    {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "list_ad_accounts", arguments: {} }
    }
  ];
  const input = messages.map((message) => JSON.stringify(message)).join("\n") + "\n";
  const child = spawnSync("node", [distEntry], {
    input,
    env: {
      ...process.env,
      META_ADS_TOKEN: token,
      META_GRAPH_API_VERSION: "v23.0",
      ...(defaultAccountId ? { META_ADS_DEFAULT_ACCOUNT_ID: defaultAccountId } : {})
    },
    encoding: "utf8",
    timeout: 20000
  });
  if (child.error) throw child.error;
  const responses = String(child.stdout ?? "")
    .split("\n")
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const response = responses.find((item) => item.id === 2);
  if (!response) {
    throw new Error(`No tools/call response received. stderr:\n${child.stderr}`);
  }
  if (response.error) throw new Error(JSON.stringify(response.error));
  assertNonEmptyAccountsSmokeResult(response.result);
  return response.result;
}

export function assertNonEmptyAccountsSmokeResult(result) {
  const text = result?.content?.[0]?.text;
  if (typeof text !== "string") {
    throw new Error("Smoke test response did not include tool text content.");
  }
  let accounts;
  try {
    accounts = JSON.parse(text);
  } catch {
    throw new Error("Smoke test response content was not valid JSON.");
  }
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error("Smoke test returned no accessible ad accounts.");
  }
}

export async function run() {
  log("Meta Ads Analytics — setup");
  log();
  checkNode();
  buildServer();

  const token = await ask("Paste the Meta System User token: ", { secret: true });
  if (!token || token.length < 20) die("Token looks too short.");

  log();
  log("→ Verifying token...");
  const me = await fetchGraph("me", token, { fields: "id,name" });
  log(`✓ Token belongs to "${me.name}" (${me.id})`);

  log("→ Listing accessible ad accounts...");
  const accountsResponse = await fetchGraph("me/adaccounts", token, {
    fields: "id,name,currency,timezone_name,account_status"
  });
  const accounts = accountsResponse.data ?? [];
  if (accounts.length === 0) die("No ad accounts accessible to this token.");
  accounts.forEach((account, index) => {
    log(`  ${index + 1}. ${account.id}  ${account.name}  (${account.currency})`);
  });

  const pick = await ask('\nDefault ad account number (or "none"): ');
  let defaultAccountId;
  if (pick.toLowerCase() !== "none") {
    const index = Number(pick) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= accounts.length) {
      die(`Invalid account selection: ${pick}`);
    }
    defaultAccountId = accounts[index].id;
    log(`✓ Default account: ${defaultAccountId}`);
  } else {
    log("✓ No default account. Claude will ask when needed.");
  }

  log();
  log("→ Registering MCP server with Claude Code (user scope)...");
  const serverConfig = buildServerConfig({ distEntry: DIST_ENTRY, token, defaultAccountId });
  let registered = 0;
  try {
    registerWithClaudeCode(serverConfig);
    log("  ✓ claude mcp add-json -s user meta-ads-analytics");
    registered++;
  } catch (error) {
    log(`  skipped Claude Code: ${error.message}`);
  }
  const desktopPath = claudeDesktopConfigPath();
  if (desktopPath && writeClaudeDesktopConfig(desktopPath, serverConfig)) {
    log(`  ✓ ${desktopPath}`);
    registered++;
  } else if (desktopPath) {
    log(`  skipped Claude Desktop: ${desktopPath} (not installed)`);
  }
  if (registered === 0) die("No Claude installation detected. Install Claude Code or Claude Desktop, then re-run setup.");

  log();
  log("→ Installing SKILL.md...");
  log(`  ✓ ${installSkill()}`);

  log();
  log("→ Running MCP smoke test...");
  await smokeTest(DIST_ENTRY, token, defaultAccountId);
  log("  ✓ MCP server responded to list_ad_accounts");

  log();
  log("Cài đặt hoàn tất. Mở Claude và hỏi tự nhiên, ví dụ:");
  log('  "Tuần này quảng cáo thế nào?"');
  log('  "Phân tích chi tiết campaign <tên>"');
  log("(Hoặc gõ /meta-ads-analytics để xem menu các báo cáo có sẵn.)");
  return { token, defaultAccountId, distEntry: DIST_ENTRY };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  run().catch((error) => die(error instanceof Error ? error.message : String(error)));
}

export { die, log };
