const fs = require("fs");

function ensureFile(path, fallbackContent) {
  if (!fs.existsSync(path)) {
    fs.writeFileSync(path, fallbackContent, "utf-8");
  }
}

function readJson(path, fallback) {
  try {
    const raw = fs.readFileSync(path, "utf-8");
    return JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
}

function writeJson(path, value) {
  fs.writeFileSync(path, JSON.stringify(value, null, 2), "utf-8");
}

module.exports = {
  ensureFile,
  readJson,
  writeJson
};
