"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const arthiqDir = path.join(root, "node_modules", "@arthiq");

function remove(dir) {
  if (!fs.existsSync(dir)) return;
  try {
    const stat = fs.lstatSync(dir);
    if (stat.isSymbolicLink()) {
      fs.unlinkSync(dir);
      return;
    }
    if (typeof fs.rmSync === "function") {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } else {
      for (const name of fs.readdirSync(dir)) {
        remove(path.join(dir, name));
      }
      fs.rmdirSync(dir);
    }
  } catch (err) {
    console.warn("preinstall: could not remove", dir, err.message);
  }
}

remove(arthiqDir);
