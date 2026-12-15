const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { extractChangelogNotes } = require("../scripts/changelog-notes");

const changelog = fs.readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8");

test("extracts the changelog section for a manifest version", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "manifest.json"), "utf8"));
  const notes = extractChangelogNotes(changelog, `v${manifest.version}`);

  assert.match(notes, new RegExp(`^## ${manifest.version}\\b`));
  assert.doesNotMatch(notes, /^## 1\.0\.0\b/m);
  assert.equal(notes.endsWith("\n"), true);
});

test("rejects a version that has no changelog section", () => {
  assert.throws(() => extractChangelogNotes(changelog, "v9.9.9"), /no section for 9\.9\.9/);
});
