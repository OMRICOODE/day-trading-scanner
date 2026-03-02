const express = require("express");
const path = require("path");
const config = require("./config");
const { nowIsrael } = require("./utils/time");
const { initStateFiles } = require("./services/stateService");
const { runScan } = require("./services/scannerService");
const {
  approveAlertAndOpenTrade,
  skipAlert,
  getPortfolioSnapshot
} = require("./services/paperTradingService");
const { generateDailyReport } = require("./services/reportService");
const { startSchedulers, refreshPositionPrices } = require("./services/schedulerService");

initStateFiles();

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(config.paths.publicDir));
app.use("/reports", express.static(config.paths.reportsDir));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    nowIsrael: nowIsrael().toISO(),
    timezone: config.timezone
  });
});

app.get("/api/portfolio", async (req, res) => {
  await refreshPositionPrices();
  res.json(getPortfolioSnapshot());
});

app.post("/api/scan/run", async (req, res) => {
  const result = await runScan("MANUAL");
  res.json(result);
});

app.post("/api/alerts/:id/approve", (req, res) => {
  if (config.demoMode) {
    return res.status(400).json({ error: "Manual approval is disabled in demo auto-trading mode." });
  }
  try {
    const result = approveAlertAndOpenTrade(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/alerts/:id/skip", (req, res) => {
  if (config.demoMode) {
    return res.status(400).json({ error: "Manual skip is disabled in demo auto-trading mode." });
  }
  try {
    const result = skipAlert(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/twilio/webhook", (req, res) => {
  if (config.demoMode) {
    return res.type("text/xml").send("<Response></Response>");
  }
  const body = String(req.body.Body || "").trim().toUpperCase();
  const [action, alertIdRaw] = body.split(/\s+/);
  const alertId = (alertIdRaw || "").trim();

  try {
    if (action === "APPROVE" && alertId) {
      approveAlertAndOpenTrade(alertId);
    } else if (action === "SKIP" && alertId) {
      skipAlert(alertId);
    }
  } catch (error) {
    // Twilio webhook should always answer 200 to avoid retries.
  }

  res.type("text/xml").send("<Response></Response>");
});

app.post("/api/reports/generate", (req, res) => {
  const file = generateDailyReport();
  res.json({ file });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(config.paths.publicDir, "index.html"));
});

startSchedulers();

app.listen(config.port, () => {
  console.log(`Scanner server running on http://localhost:${config.port}`);
});
