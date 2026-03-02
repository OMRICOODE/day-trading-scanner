const fs = require("fs");
const config = require("../config");
const { readJson, writeJson, ensureFile } = require("../utils/storage");

const defaultState = {
  startingBalance: config.startingBalance,
  cash: config.startingBalance,
  openPositions: [],
  closedTrades: [],
  pendingAlerts: [],
  equityCurve: [],
  dailySnapshots: [],
  lastReportDate: null
};

function initStateFiles() {
  if (!fs.existsSync(config.paths.dataDir)) {
    fs.mkdirSync(config.paths.dataDir, { recursive: true });
  }
  ensureFile(config.paths.stateFile, JSON.stringify(defaultState, null, 2));
  ensureFile(config.paths.scanLogFile, "[]");
}

function getState() {
  return readJson(config.paths.stateFile, defaultState);
}

function saveState(nextState) {
  writeJson(config.paths.stateFile, nextState);
}

function appendScanLog(entry) {
  const current = readJson(config.paths.scanLogFile, []);
  current.push(entry);
  const trimmed = current.slice(-5000);
  writeJson(config.paths.scanLogFile, trimmed);
}

module.exports = {
  initStateFiles,
  getState,
  saveState,
  appendScanLog
};
