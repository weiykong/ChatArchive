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
  assert.ok(!js.includes("await")); // synchronous by design
});