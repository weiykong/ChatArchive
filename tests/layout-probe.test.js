const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildFingerprintJs,
  loadPlatformAdapters,
  diffFingerprints
} = require("../scripts/layout-probe");

function fp(overrides = {}) {
  return {
    ok: true,
    platform: "grok",
    url: "https://grok.com/share/example",
    title: "Shared Grok Conversation",
    capturedAt: "2026-12-14T00:00:00.000Z",
    bodyLen: 1500,
    totalElements: 1000,
    universal: { "[role='article']": 2, article: 0, "[data-turn]": 0 },
    strategies: {
      "grok-bubbles": {
        messages: { "div.message-bubble": 0, article: 0 },
        content: { ".prose": 0 }
      },
      "grok-generic": {
        messages: { "[role='article']": 2 },
        content: { "[role='article']": 2 }
      }
    },
    bestStrategyId: "grok-generic",
    ...overrides
  };
}

test("loads all platform adapters from src/content/platforms.js", () => {
  const platforms = loadPlatformAdapters();
  assert.ok(platforms.adapters.length >= 13);
  assert.equal(platforms.findAdapter("grok.com").id, "grok");
  assert.equal(platforms.findAdapter("chatgpt.com").id, "chatgpt");
  assert.equal(platforms.findAdapter("nowhere.example"), null);
});

test("identical fingerprints pass", () => {
  const base = fp();
  const live = JSON.parse(JSON.stringify(base));
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "PASS");
  assert.deepEqual(result.structural, []);
});

test("selector presence flip is structural drift", () => {
  const base = fp();
  const live = fp();
  live.universal["[role='article']"] = 0;
  live.strategies["grok-generic"].messages["[role='article']"] = 0;
  live.bestStrategyId = null;
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "DRIFT");
  assert.ok(result.structural.some((s) => s.includes("presence flip")));
  assert.ok(result.structural.some((s) => s.includes("bestStrategyId changed")));
});

test("count-only changes are informational, not drift", () => {
  const base = fp();
  const live = fp();
  live.universal["[role='article']"] = 5; // still > 0
  live.bodyLen = 2200;
  live.totalElements = 1400;
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "PASS");
  assert.ok(result.informational.some((s) => s.includes("bodyLen")));
});

test("unrendered capture reports EMPTY instead of drift", () => {
  const base = fp();
  const live = fp({
    bodyLen: 76,
    totalElements: 731,
    universal: {
      "[role='article']": 0,
      article: 0,
      "[data-message-author-role]": 0,
      "[data-testid*='message']": 0,
      "[class*='message']": 0,
      "[data-turn]": 0
    },
    strategies: {
      "grok-bubbles": {
        messages: { "div.message-bubble": 0, article: 0 },
        content: { ".prose": 0 }
      },
      "grok-generic": {
        messages: { "[role='article']": 0 },
        content: { "[role='article']": 0 }
      }
    },
    bestStrategyId: null
  });
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "EMPTY");
  assert.deepEqual(result.structural, []);
});

test("fingerprint JS is self-contained and references the platforms registry", () => {
  const js = buildFingerprintJs();
  assert.ok(js.includes("findAdapter"));
  assert.ok(js.includes("location.hostname"));
  assert.ok(js.includes("__fpDone")); // async API enrichment polling flag
  assert.ok(js.includes("/api/v0/share/content")); // deepseek API spec embedded
});

function apiFp(overrides = {}) {
  return {
    status: "ok",
    code: 0,
    title: "Shared Conversation",
    messageCount: 12,
    roles: ["ASSISTANT", "USER"],
    firstMessageKeys: ["message_id", "role"],
    topKeys: ["messages", "title"],
    ...overrides
  };
}

test("api role/key changes are structural drift", () => {
  const base = fp({ api: apiFp() });
  const live = fp({ api: apiFp({ roles: ["USER"], firstMessageKeys: ["message_id", "role", "extra"] }) });
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "DRIFT");
  assert.ok(result.structural.some((s) => s.includes("api roles changed")));
  assert.ok(result.structural.some((s) => s.includes("api firstMessageKeys changed")));
});

test("api messageCount-only change is informational", () => {
  const base = fp({ api: apiFp() });
  const live = fp({ api: apiFp({ messageCount: 13 }) });
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "PASS");
  assert.ok(result.informational.some((s) => s.includes("api messageCount")));
});

test("api probe failure is structural drift", () => {
  const base = fp({ api: apiFp() });
  const live = fp({ api: apiFp({ status: "http-403", messageCount: 0, roles: [], firstMessageKeys: [], topKeys: [] }) });
  const result = diffFingerprints(base, live);
  assert.equal(result.status, "DRIFT");
  assert.ok(result.structural.some((s) => s.includes("api status changed")));
});

test("working api probe prevents EMPTY status on sparse DOM", () => {
  const base = fp({ api: apiFp() });
  const live = fp({
    bodyLen: 346,
    universal: { "[role='article']": 0, article: 0, "[data-message-author-role]": 0, "[data-testid*='message']": 0, "[class*='message']": 0, "[data-turn]": 0 },
    strategies: { "deepseek-generic": { messages: { "[class*='message']": 0 }, content: {} } },
    bestStrategyId: null,
    api: apiFp()
  });
  const result = diffFingerprints(base, live);
  assert.notEqual(result.status, "EMPTY");
});