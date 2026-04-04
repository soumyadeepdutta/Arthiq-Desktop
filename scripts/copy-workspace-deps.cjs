"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const dbTargetDir = path.join(root, "node_modules", "@arthiq", "db");
const dbPkg = path.join(root, "packages", "db");
const coreTargetDir = path.join(root, "node_modules", "@arthiq", "core");
const corePkg = path.join(root, "packages", "core");

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

function rimraf(dir) {
  if (!fs.existsSync(dir)) return;
  const stat = fs.lstatSync(dir);
  if (stat.isSymbolicLink()) {
    fs.unlinkSync(dir);
    return;
  }
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(dir)) {
      rimraf(path.join(dir, name));
    }
    fs.rmdirSync(dir);
  } else {
    fs.unlinkSync(dir);
  }
}

function copyPackage(name, targetDir, pkgPath, copyNodeModules) {
  if (fs.existsSync(targetDir)) {
    rimraf(targetDir);
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(path.join(pkgPath, "package.json"), path.join(targetDir, "package.json"));

  const distSrc = path.join(pkgPath, "dist");
  if (fs.existsSync(distSrc)) {
    copyRecursive(distSrc, path.join(targetDir, "dist"));
  } else {
    console.error(`scripts/copy-workspace-deps: ${pkgPath}/dist not found. Run build first.`);
    process.exit(1);
  }

  if (copyNodeModules) {
    const nodeModules = path.join(pkgPath, "node_modules");
    if (fs.existsSync(nodeModules)) {
      copyRecursive(nodeModules, path.join(targetDir, "node_modules"));
    }
  }
}

fs.mkdirSync(path.join(root, "node_modules", "@arthiq"), { recursive: true });

copyPackage("@arthiq/db", dbTargetDir, dbPkg, true);
console.log("Copied @arthiq/db to node_modules.");

copyPackage("@arthiq/core", coreTargetDir, corePkg, false);
console.log("Copied @arthiq/core to node_modules.");
