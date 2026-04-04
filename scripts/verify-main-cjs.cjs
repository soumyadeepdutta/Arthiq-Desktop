"use strict";
const fs = require("fs");
const path = require("path");

const mainPath = path.join(__dirname, "..", "apps", "desktop", "dist", "main", "main.js");
if (!fs.existsSync(mainPath)) {
  console.error("verify-main-cjs: main entry not found:", mainPath);
  process.exit(1);
}
const content = fs.readFileSync(mainPath, "utf8");
if (/^\s*import\s+/.test(content) || content.includes("import {")) {
  console.error("verify-main-cjs: main process must be CommonJS but main.js contains ESM 'import'. Fix apps/desktop/tsconfig.json (module: CommonJS).");
  process.exit(1);
}
console.log("verify-main-cjs: main entry is CommonJS OK");
