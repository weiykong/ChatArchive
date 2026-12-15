const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RUNTIME_FILES = [
  "manifest.json",
  "popup.html",
  "assets/icon-16.png",
  "assets/icon-32.png",
  "assets/icon-48.png",
  "assets/icon-128.png",
  "src/background/service-worker.js",
  "src/popup/popup.js",
  "src/content/namespace.js",
  "src/content/utils.js",
  "src/content/platforms.js",
  "src/content/extractor.js",
  "src/content/exporters.js",
  "src/content/runner.js",
  "src/print/print.html",
  "src/print/print.js"
];

const GENERATED_FILES = ["sidepanel.html", "sidepanel.js"];

function readManifest(root) {
  return JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
}

function filesReferencedByManifest(manifest) {
  return [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    manifest.side_panel?.default_path,
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {})
  ].filter(Boolean);
}

function listFiles(directory, base = directory) {
  const files = [];

  fs.readdirSync(directory, { withFileTypes: true }).forEach((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(fullPath, base));
      return;
    }

    files.push(path.relative(base, fullPath).split(path.sep).join("/"));
  });

  return files.sort();
}

function runVite(root, outDir) {
  const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");
  const result = spawnSync(
    process.execPath,
    [viteBin, "build", "--config", "vite.config.ts", "--outDir", outDir],
    {
      cwd: root,
      encoding: "utf8"
    }
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(
      `Vite build failed while packaging the side panel.\n${result.stdout || ""}\n${result.stderr || ""}`
    );
  }
}

function assertPackaged(staging, manifest) {
  filesReferencedByManifest(manifest).forEach((relativePath) => {
    if (!fs.existsSync(path.join(staging, relativePath))) {
      throw new Error(`Package is missing ${relativePath}, which manifest.json references.`);
    }
  });

  const packagedFiles = listFiles(staging);
  packagedFiles.forEach((relativePath) => {
    if (
      relativePath.endsWith(".ts") ||
      relativePath.endsWith(".map") ||
      relativePath.includes("node_modules/") ||
      relativePath.startsWith("tests/")
    ) {
      throw new Error(`Package includes ${relativePath}, which the extension does not need.`);
    }
  });

  packagedFiles
    .filter((relativePath) => relativePath.endsWith(".js") || relativePath.endsWith(".html"))
    .forEach((relativePath) => {
      const source = fs.readFileSync(path.join(staging, relativePath), "utf8");
      const references =
        source.match(/src\/(?:content|print|popup|background)\/[A-Za-z0-9._-]+\.(?:js|html)/g) ||
        [];
      references.forEach((reference) => {
        if (!fs.existsSync(path.join(staging, reference))) {
          throw new Error(`${relativePath} references missing file ${reference}`);
        }
      });
    });
}

async function stageExtension(root = process.cwd(), stagingDir) {
  const manifest = readManifest(root);
  const staging = stagingDir || path.join(root, "dist", `chatarchive-${manifest.version}`);
  const viteOut = fs.mkdtempSync(path.join(os.tmpdir(), "chatarchive-vite-"));

  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });

  try {
    RUNTIME_FILES.forEach((relativePath) => {
      const destination = path.join(staging, relativePath);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(path.join(root, relativePath), destination);
    });

    runVite(root, viteOut);

    const sidepanelHtmlPath = path.join(viteOut, "sidepanel.html");
    const sidepanelJsPath = path.join(viteOut, "sidepanel.js");
    const sidepanelHtml = fs.readFileSync(sidepanelHtmlPath, "utf8");
    const rewritten = sidepanelHtml.replace(
      /(<script\b[^>]*\bsrc=")\/sidepanel\.js(")/,
      "$1sidepanel.js$2"
    );

    if (rewritten === sidepanelHtml || !rewritten.includes('src="sidepanel.js"')) {
      throw new Error("Built sidepanel.html does not reference /sidepanel.js.");
    }

    fs.writeFileSync(path.join(staging, "sidepanel.html"), rewritten);
    fs.copyFileSync(sidepanelJsPath, path.join(staging, "sidepanel.js"));
    assertPackaged(staging, manifest);
  } finally {
    fs.rmSync(viteOut, { recursive: true, force: true });
  }

  return {
    staging,
    version: manifest.version,
    manifest
  };
}

function zipDirectory(staging) {
  const outputFile = `${staging}.zip`;
  fs.rmSync(outputFile, { force: true });

  const result = spawnSync("zip", ["-rq", path.basename(outputFile), path.basename(staging)], {
    cwd: path.dirname(staging),
    encoding: "utf8"
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(result.stderr || `zip exited with status ${result.status}`);
  }

  return outputFile;
}

async function main() {
  const { staging, version } = await stageExtension(process.cwd());
  const zipFile = zipDirectory(staging);
  process.stdout.write(
    `${path.relative(process.cwd(), zipFile)} (${version}, unpacked at ${path.relative(process.cwd(), staging)})\n`
  );
}

module.exports = {
  GENERATED_FILES,
  RUNTIME_FILES,
  filesReferencedByManifest,
  listFiles,
  stageExtension,
  zipDirectory
};

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
  });
}
