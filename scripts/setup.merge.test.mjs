import { test } from "node:test";
import assert from "node:assert/strict";
import { assertNonEmptyAccountsSmokeResult, buildServerConfig, mergeMcpConfig } from "./setup.mjs";

test("buildServerConfig produces a valid stdio MCP server config", () => {
  const cfg = buildServerConfig({ distEntry: "/x/index.js", token: "TOK", defaultAccountId: "act_1" });
  assert.equal(cfg.command, "node");
  assert.deepEqual(cfg.args, ["/x/index.js"]);
  assert.equal(cfg.env.META_ADS_TOKEN, "TOK");
  assert.equal(cfg.env.META_GRAPH_API_VERSION, "v23.0");
  assert.equal(cfg.env.META_ADS_DEFAULT_ACCOUNT_ID, "act_1");
});

test("buildServerConfig omits default account when not provided", () => {
  const cfg = buildServerConfig({ distEntry: "/x/index.js", token: "TOK" });
  assert.equal(cfg.env.META_ADS_DEFAULT_ACCOUNT_ID, undefined);
});

test("mergeMcpConfig adds entry to empty config", () => {
  const result = mergeMcpConfig({}, { command: "node", args: ["/x/index.js"], env: {} });
  assert.equal(result.mcpServers["meta-ads-analytics"].command, "node");
});

test("mergeMcpConfig preserves other server entries", () => {
  const existing = { mcpServers: { muapi: { command: "node", args: ["/y/m.js"] } } };
  const result = mergeMcpConfig(existing, { command: "node", args: ["/x/index.js"], env: {} });
  assert.ok(result.mcpServers.muapi);
  assert.ok(result.mcpServers["meta-ads-analytics"]);
});

test("mergeMcpConfig preserves other top-level keys", () => {
  const result = mergeMcpConfig({ model: "opus", mcpServers: {} }, { command: "node", args: ["/x"], env: {} });
  assert.equal(result.model, "opus");
});

test("smoke test result requires at least one account", () => {
  assert.doesNotThrow(() =>
    assertNonEmptyAccountsSmokeResult({ content: [{ text: JSON.stringify([{ id: "act_1" }]) }] })
  );
  assert.throws(
    () => assertNonEmptyAccountsSmokeResult({ content: [{ text: "[]" }] }),
    /no accessible ad accounts/i
  );
});
