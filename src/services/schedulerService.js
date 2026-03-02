const cron = require("node-cron");
const config = require("../config");
const { nowIsrael, isUsMarketOpen } = require("../utils/time");
const { runScan } = require("./scannerService");
const { generateDailyReport } = require("./reportService");
const { getState, appendScanLog } = require("./stateService");
const { updateOpenPositions } = require("./paperTradingService");
const { getQuote } = require("./finnhubService");

async function refreshPositionPrices() {
  const state = getState();
  if (!state.openPositions.length || !isUsMarketOpen()) {
    return;
  }

  const latestPrices = {};
  for (const position of state.openPositions) {
    try {
      const quote = await getQuote(position.symbol);
      latestPrices[position.symbol] = { price: quote.c };
    } catch (error) {
      appendScanLog({
        ts: nowIsrael().toISO(),
        level: "error",
        symbol: position.symbol,
        message: `Price refresh failed: ${error.message}`
      });
    }
  }
  updateOpenPositions(latestPrices);
}

function startSchedulers() {
  cron.schedule(
    "*/5 * * * 1-5",
    async () => {
      const result = await runScan("SCHEDULED");
      appendScanLog({
        ts: nowIsrael().toISO(),
        level: "info",
        message: "scan cycle completed",
        result
      });
    },
    { timezone: config.marketTimezone }
  );

  cron.schedule(
    "* * * * 1-5",
    async () => {
      await refreshPositionPrices();
    },
    { timezone: config.marketTimezone }
  );

  // Runs exactly at market close in New York (auto-adjusts DST).
  cron.schedule(
    "0 16 * * 1-5",
    () => {
      const fileName = generateDailyReport();
      appendScanLog({
        ts: nowIsrael().toISO(),
        level: "info",
        message: fileName ? `daily report generated: ${fileName}` : "daily report skipped"
      });
    },
    { timezone: config.marketTimezone }
  );
}

module.exports = {
  startSchedulers,
  refreshPositionPrices
};
