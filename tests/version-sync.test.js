const test = require("node:test");
const assert = require("node:assert/strict");
const { checkVersions } = require("../scripts/check-versions");

test("manifest.json is the only version source of truth", () => {
  assert.deepEqual(checkVersions(process.cwd()), []);
});
