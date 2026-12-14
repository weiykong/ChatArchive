#!/usr/bin/env node
// Weekly real-browser DOM-layout probe for ChatArchive.
//
// The daily GitHub CI live-smoke runs HEADLESS Playwright and only reaches
// ChatGPT. This probe is meant to be driven by Hermes's real browser
// (browser_exec), which has a real fingerprint and reaches platforms headless
// cannot (e.g. Grok share pages render; DeepSeek no longer CloudFront-403s).
//
// It computes a SYNCHRONOUS layout fingerprint from each platform adapter's
// real selectors (no scroll loop -> no hangs). Drift = a selector flipping
// 0<->>0, bestStrategyId changing, or platform mismatch. Count-only changes
// are informational (lazy-load / content wiggle), not structural drift.
//
// Commands:
//   node scripts/layout-probe.js emit-js            print the browser fingerprint JS
//   node scripts/layout-probe.js targets            print the target list (platform+url)
//   node scripts/layout-probe.js record <platform> <fingerprint.json>
//   node scripts/layout-probe.js diff <platform> <fingerprint.json>
//
// Browser usage per target: load ONLY namespace.js + platforms.js into the page
// (the fingerprint needs window.ChatArchive.platforms.findAdapter), then eval
// the emit-js payload.

const fs = require("node:fs");
const path = require("node:path");

const root = process.cwd();
const baselineDir = path.join(
  root,
  process.env.LAYOUT_BASELINE_DIR || "tests/layout-baselines"
);
const targetsFile = path.join(root, "scripts/layout-probe-targets.json");

// Universal layout signals that are useful even when a platform's own selectors
// do not match (e.g. ChatGPT share pages extract from state, not these DOM nodes).
const UNIVERSAL_SELECTORS = [
  "[role='article']",
  "article",
  "[data-message-author-role]",
  "[data-testid*='message']",
  "[class*='message']",
  "[data-turn]"
];

// Platforms whose share pages carry their truth in an internal JSON API rather
// than the DOM (DeepSeek share pages render a virtual list that stays empty for
// anonymous/robot sessions). The probe fetches these from the page context and
// records a STRUCTURAL summary only — never conversation content (baselines are
// committed to git).
const API_SPECS = {
  deepseek: {
    idFromPath: "/\\/share\\/([A-Za-z0-9_-]+)/",
    urlTemplate: "/api/v0/share/content?share_id=$1"
  }
};

function loadPlatformAdapters() {
  const fakeWindow = {};
  // namespace.js must run first: platforms.js does `const app = globalScope.ChatArchive`.
  for (const file of ["namespace.js", "platforms.js"]) {
    const src = fs.readFileSync(path.join(root, "src/content", file), "utf8");
    // eslint-disable-next-line no-new-func
    new Function("window", src)(fakeWindow);
  }
  const platforms = fakeWindow.ChatArchive && fakeWindow.ChatArchive.platforms;
  if (!platforms || !Array.isArray(platforms.adapters)) {
    throw new Error("Failed to load platform adapters from src/content/platforms.js");
  }
  return platforms;
}

function buildFingerprintJs() {
  // Two-phase fingerprint, safe for synchronous js() evaluation:
  //  1. DOM fingerprint computed synchronously -> stored on window.__fp.
  //  2. If the platform has an API spec and the URL matches, an async fetch
  //     enriches window.__fp.api and flips window.__fpDone when settled.
  //     Callers poll window.__fpDone, then read window.__fp.
  // Returns the DOM fingerprint (api may be absent until polling finishes).
  const apiSpecs = Object.entries(API_SPECS).map(
    ([platform, spec]) =>
      `{ platform: ${JSON.stringify(platform)}, idFromPath: ${spec.idFromPath}, urlTemplate: ${JSON.stringify(spec.urlTemplate)} }`
  );
  return `(() => {
    const CA = window.ChatArchive;
    if (!CA || !CA.platforms || !CA.platforms.findAdapter) {
      return { ok: false, error: "ChatArchive.platforms not loaded" };
    }
    const adapter = CA.platforms.findAdapter(location.hostname);
    const q = (s) => { try { return document.querySelectorAll(s).length; } catch (e) { return -1; } };
    const universal = {};
    for (const s of ${JSON.stringify(UNIVERSAL_SELECTORS)}) universal[s] = q(s);
    const strategies = {};
    let best = null;
    if (adapter) {
      for (const st of adapter.strategies || []) {
        const m = {};
        const c = {};
        for (const s of st.messageSelectors || []) m[s] = q(s);
        for (const s of st.contentSelectors || []) c[s] = q(s);
        strategies[st.id] = { messages: m, content: c };
        if (!best && (st.messageSelectors || []).some((s) => q(s) > 0)) best = st.id;
      }
    }
    const fp = {
      ok: true,
      platform: adapter ? adapter.id : null,
      url: location.href.split("?")[0],
      title: document.title,
      capturedAt: new Date().toISOString(),
      bodyLen: document.body ? document.body.innerText.length : 0,
      totalElements: document.getElementsByTagName("*").length,
      universal,
      strategies,
      bestStrategyId: best
    };
    window.__fp = fp;
    window.__fpDone = true;
    // Async API enrichment (structural summary only — never content).
    const API_SPECS = [${apiSpecs.join(", ")}];
    const spec = API_SPECS.find((s) => s.platform === fp.platform);
    const m = spec && location.pathname.match(new RegExp(spec.idFromPath));
    if (spec && m) {
      window.__fpDone = false;
      const apiUrl = spec.urlTemplate.replace("$1", encodeURIComponent(m[1]));
      fetch(apiUrl, { credentials: "include" })
        .then(async (r) => {
          const text = await r.text();
          let j = null;
          try { j = JSON.parse(text); } catch (e) { /* non-JSON body */ }
          const bd = j && j.data && j.data.biz_data;
          const msgs = bd && Array.isArray(bd.messages) ? bd.messages : [];
          const roles = [...new Set(msgs.map((x) => x && x.role).filter(Boolean))].sort();
          const firstKeys =
            msgs.length && msgs[0] && typeof msgs[0] === "object"
              ? Object.keys(msgs[0]).sort()
              : [];
          fp.api = {
            status: r.ok ? "ok" : "http-" + r.status,
            code: j && j.code !== undefined ? j.code : null,
            title: bd && typeof bd.title === "string" ? bd.title.slice(0, 80) : null,
            messageCount: msgs.length,
            roles,
            firstMessageKeys: firstKeys,
            topKeys: bd ? Object.keys(bd).sort() : []
          };
        })
        .catch((e) => {
          fp.api = { status: "error", error: String(e).slice(0, 120) };
        })
        .finally(() => { window.__fpDone = true; });
    }
    return fp;
  })();`;
}

function getTargets() {
  if (!fs.existsSync(targetsFile)) return [];
  return JSON.parse(fs.readFileSync(targetsFile, "utf8"));
}

function baselinePath(platform) {
  return path.join(baselineDir, platform + ".json");
}

function readFingerprint(file) {
  const fp = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!fp || fp.ok === false) {
    throw new Error("Fingerprint file is not a valid ok fingerprint: " + file);
  }
  return fp;
}

// Presence map: selector -> boolean (matched or not). Structural drift keys off
// presence flips, not raw counts.
function presenceMap(fp) {
  const presence = {};
  for (const [sel, n] of Object.entries(fp.universal || {})) {
    presence["universal:" + sel] = n > 0;
  }
  for (const [stratId, strat] of Object.entries(fp.strategies || {})) {
    for (const [sel, n] of Object.entries(strat.messages || {})) {
      presence[stratId + ":msg:" + sel] = n > 0;
    }
    for (const [sel, n] of Object.entries(strat.content || {})) {
      presence[stratId + ":content:" + sel] = n > 0;
    }
  }
  return presence;
}

function diffFingerprints(baseline, live) {
  // Unrendered/blocked capture: no message-like nodes anywhere, barely any text,
  // and no working API probe. Share pages can render empty intermittently
  // (consent walls, lazy loads); report EMPTY instead of false drift.
  const apiOk = live.api && live.api.status === "ok" && (live.api.messageCount || 0) > 0;
  const liveHits =
    apiOk ||
    Object.values(presenceMap(live)).some(Boolean) ||
    (live.bodyLen || 0) > 300;
  if (!liveHits) {
    return {
      status: "EMPTY",
      structural: [],
      informational: ["live page rendered no message-like nodes and bodyLen <= 300"]
    };
  }

  const structural = [];
  const informational = [];

  if (baseline.platform !== live.platform) {
    structural.push(`platform changed: ${baseline.platform} -> ${live.platform}`);
  }
  if (baseline.bestStrategyId !== live.bestStrategyId) {
    structural.push(
      `bestStrategyId changed: ${baseline.bestStrategyId} -> ${live.bestStrategyId}`
    );
  }

  const bp = presenceMap(baseline);
  const lp = presenceMap(live);
  const keys = new Set([...Object.keys(bp), ...Object.keys(lp)]);
  for (const key of keys) {
    const was = bp[key] === true;
    const is = lp[key] === true;
    if (was !== is) {
      structural.push(`presence flip ${key}: ${was} -> ${is}`);
    }
  }

  // Informational: counts changed but presence unchanged.
  const countPairs = [
    ["bodyLen", baseline.bodyLen, live.bodyLen],
    ["totalElements", baseline.totalElements, live.totalElements]
  ];
  for (const [name, a, b] of countPairs) {
    if (a !== b) informational.push(`${name}: ${a} -> ${b}`);
  }

  // API structure comparison (platforms with an API spec, e.g. deepseek).
  // Structural: probe status, role set, message-object key set, biz_data keys.
  // Informational: messageCount (fixed share URL should be stable, but a
  // transient partial read shouldn't page anyone).
  const ba = baseline.api;
  const la = live.api;
  if (ba || la) {
    if (ba && !la) {
      structural.push("api probe missing in live capture");
    } else if (!ba && la) {
      structural.push("api probe appeared (new API spec or URL change)");
    } else if (ba && la) {
      if (ba.status !== la.status) {
        structural.push(`api status changed: ${ba.status} -> ${la.status}`);
      }
      const jS = (v) => JSON.stringify(v || []);
      if (jS(ba.roles) !== jS(la.roles)) {
        structural.push(`api roles changed: ${jS(ba.roles)} -> ${jS(la.roles)}`);
      }
      if (jS(ba.firstMessageKeys) !== jS(la.firstMessageKeys)) {
        structural.push("api firstMessageKeys changed");
      }
      if (jS(ba.topKeys) !== jS(la.topKeys)) {
        structural.push(`api biz_data topKeys changed: ${jS(ba.topKeys)} -> ${jS(la.topKeys)}`);
      }
      if (ba.messageCount !== la.messageCount) {
        informational.push(`api messageCount: ${ba.messageCount} -> ${la.messageCount}`);
      }
      if (la.status === "ok" && !la.messageCount) {
        structural.push("api ok but zero messages (share may have expired)");
      }
    }
  }

  return {
    status: structural.length ? "DRIFT" : "PASS",
    structural,
    informational
  };
}

function cmdRecord(platform, file) {
  const fp = readFingerprint(file);
  fs.mkdirSync(baselineDir, { recursive: true });
  const out = {
    platform,
    expectedPlatform: fp.platform,
    url: fp.url,
    recordedAt: new Date().toISOString(),
    fingerprint: fp
  };
  fs.writeFileSync(baselinePath(platform), JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log(`Recorded baseline for ${platform} -> ${baselinePath(platform)}`);
}

function cmdDiff(platform, file) {
  const bp = baselinePath(platform);
  if (!fs.existsSync(bp)) {
    console.log(`MISSING_BASELINE ${platform} (no ${bp}); run 'record' first`);
    process.exitCode = 2;
    return;
  }
  const baseline = JSON.parse(fs.readFileSync(bp, "utf8"));
  const live = readFingerprint(file);
  const result = diffFingerprints(baseline.fingerprint, live);
  console.log(`=== ${platform} :: ${result.status} ===`);
  console.log(`url: ${live.url}`);
  console.log(`title: ${live.title}`);
  console.log(`bestStrategyId: ${live.bestStrategyId}`);
  if (result.structural.length) {
    console.log("STRUCTURAL DRIFT:");
    for (const s of result.structural) console.log("  - " + s);
  }
  if (result.informational.length) {
    console.log("informational (count) changes:");
    for (const s of result.informational) console.log("  - " + s);
  }
  process.exitCode = result.status === "DRIFT" ? 1 : 0;
}

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  switch (cmd) {
    case "emit-js":
      console.log(buildFingerprintJs());
      break;
    case "targets":
      console.log(JSON.stringify(getTargets(), null, 2));
      break;
    case "record":
      if (args.length < 2) throw new Error("usage: record <platform> <fingerprint.json>");
      cmdRecord(args[0], args[1]);
      break;
    case "diff":
      if (args.length < 2) throw new Error("usage: diff <platform> <fingerprint.json>");
      cmdDiff(args[0], args[1]);
      break;
    default:
      console.error(
        "usage: layout-probe.js <emit-js|targets|record|diff> [args]\n" +
          "  emit-js   print browser fingerprint JS\n" +
          "  targets   print target list\n" +
          "  record    record baseline from a fingerprint json\n" +
          "  diff      diff a fingerprint json against the baseline"
      );
      process.exitCode = cmd ? 1 : 0;
  }
}

if (require.main === module) main();

module.exports = { buildFingerprintJs, loadPlatformAdapters, diffFingerprints, getTargets };