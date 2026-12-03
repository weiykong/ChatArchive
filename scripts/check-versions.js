const fs = require("node:fs");
const path = require("node:path");

function readJson(root, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function checkVersions(root = process.cwd()) {
  const manifest = readJson(root, "manifest.json");
  const packageJson = readJson(root, "package.json");
  const packageLock = readJson(root, "package-lock.json");
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const namespace = fs.readFileSync(path.join(root, "src/content/namespace.js"), "utf8");
  const runner = fs.readFileSync(path.join(root, "src/content/runner.js"), "utf8");
  const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
  const version = manifest.version;
  const errors = [];

  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    errors.push(`manifest.json version "${version}" is not major.minor.patch`);
  }

  if (packageJson.version !== version) {
    errors.push(`package.json version is ${packageJson.version}; manifest.json is ${version}`);
  }

  if (packageLock.version !== version) {
    errors.push(`package-lock.json version is ${packageLock.version}; manifest.json is ${version}`);
  }

  if (packageLock.packages?.[""]?.version !== version) {
    errors.push(
      `package-lock.json packages[""].version is ${packageLock.packages?.[""]?.version}; manifest.json is ${version}`
    );
  }

  const badge = readme.match(/badge\/version-(\d+\.\d+\.\d+)-/);
  if (!badge) {
    errors.push("README.md is missing the version badge");
  } else if (badge[1] !== version) {
    errors.push(`README version badge is ${badge[1]}; manifest.json is ${version}`);
  }

  if (!namespace.includes(`version: "${version}"`)) {
    errors.push(`src/content/namespace.js does not set version ${version}`);
  }

  if (!runner.includes(`app.version || "${version}"`)) {
    errors.push(`src/content/runner.js fallback version is not ${version}`);
  }

  const changelogHeader = new RegExp(`^## ${version.replace(/\./g, "\\.")}\\b`, "m");
  if (!changelogHeader.test(changelog)) {
    errors.push(`CHANGELOG.md has no section for ${version}`);
  }

  return errors;
}

function main() {
  const errors = checkVersions(process.cwd());
  if (errors.length === 0) {
    const version = JSON.parse(fs.readFileSync("manifest.json", "utf8")).version;
    process.stdout.write(`Versions match manifest.json ${version}\n`);
    return;
  }

  errors.forEach((error) => {
    process.stderr.write(`${error}\n`);
  });
  process.exitCode = 1;
}

module.exports = {
  checkVersions
};

if (require.main === module) {
  main();
}
