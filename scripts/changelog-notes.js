const fs = require("node:fs");
const path = require("node:path");

function extractChangelogNotes(markdown, version) {
  const normalized = String(version || "")
    .trim()
    .replace(/^v/, "");

  if (!/^\d+\.\d+\.\d+$/.test(normalized)) {
    throw new Error(`Version must look like 1.2.3 or v1.2.3, received "${version}"`);
  }

  const header = new RegExp(`^## ${normalized.replace(/\./g, "\\.")}\\b.*$`, "m");
  const match = header.exec(markdown);
  if (!match) {
    throw new Error(`CHANGELOG.md has no section for ${normalized}`);
  }

  const rest = markdown.slice(match.index + match[0].length);
  const nextHeader = rest.search(/^## /m);
  const section = (match[0] + (nextHeader === -1 ? rest : rest.slice(0, nextHeader))).trim();
  return `${section}\n`;
}

function main() {
  const version = process.argv[2];
  if (!version) {
    process.stderr.write("Usage: node scripts/changelog-notes.js <version>\n");
    process.exitCode = 1;
    return;
  }

  const markdown = fs.readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8");
  process.stdout.write(extractChangelogNotes(markdown, version));
}

module.exports = {
  extractChangelogNotes
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
