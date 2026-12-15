const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const {
  GENERATED_FILES,
  RUNTIME_FILES,
  filesReferencedByManifest,
  listFiles,
  stageExtension,
  zipDirectory
} = require("../scripts/package-extension");

test("packages only the files the extension needs", async () => {
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), "chatarchive-package-"));
  fs.rmSync(staging, { recursive: true, force: true });

  try {
    const staged = await stageExtension(process.cwd(), staging);
    const packaged = listFiles(staging);
    const expected = [...RUNTIME_FILES, ...GENERATED_FILES].sort();
    const manifest = JSON.parse(fs.readFileSync(path.join(staging, "manifest.json"), "utf8"));

    assert.deepEqual(packaged, expected);
    assert.equal(manifest.version, staged.version);
    filesReferencedByManifest(manifest).forEach((relativePath) => {
      assert.equal(fs.existsSync(path.join(staging, relativePath)), true, relativePath);
    });
    assert.match(
      fs.readFileSync(path.join(staging, "sidepanel.html"), "utf8"),
      /src="sidepanel\.js"/
    );
    assert.doesNotMatch(
      fs.readFileSync(path.join(staging, "sidepanel.js"), "utf8"),
      /Qwen Chat|Windsurf|Continue/
    );

    const zipFile = zipDirectory(staging);
    const listing = spawnSync("unzip", ["-l", zipFile], { encoding: "utf8" });
    assert.equal(listing.status, 0, listing.stderr);
    assert.match(listing.stdout, /manifest\.json/);
    assert.match(listing.stdout, /src\/content\/platforms\.js/);
    assert.doesNotMatch(listing.stdout, /node_modules|\.ts|package\.json|tests\//);
    fs.rmSync(zipFile, { force: true });
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
});
