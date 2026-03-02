const { DateTime } = require("luxon");
const config = require("../config");
const { calcRsi, average } = require("../utils/indicators");
const { nowIsrael, isUsMarketOpen } = require("../utils/time");
const finnhub = require("./finnhubService");
const { appendScanLog, getState } = require("./stateService");
const { executeSignalTrade } = require("./paperTradingService");

let cachedSymbols = [];
let symbolsLoadedAt = null;
let scannerBusy = false;

async function loadSymbols() {
  const shouldRefresh =
    !cachedSymbols.length ||
    !symbolsLoadedAt ||
    DateTime.fromISO(symbolsLoadedAt).diffNow("hours").hours < -12;

  if (shouldRefresh) {
    const all = await finnhub.getUsSymbols();
    cachedSymbols = all.slice(0, config.maxSymbols);
    symbolsLoadedAt = new Date().toISOString();
  }
  return cachedSymbols;
}

function signalConfidence(triggeredSignals, quote) {
  let score = triggeredSignals.length * 2;
  if (Math.abs(quote.dp || 0) >= 5) {
    score += 2;
  }
  return Math.min(10, Math.max(1, score));
}

async function analyzeSymbol(item) {
  const symbol = item.symbol;
  const nowSec = Math.floor(Date.now() / 1000);
  const oneYearAgo = nowSec - 366 * 24 * 60 * 60;
  const sixtyDaysAgo = nowSec - 60 * 24 * 60 * 60;
  const tenHoursAgo = nowSec - 10 * 60 * 60;

  const [quote, dailyCandles, intradayCandles, news] = await Promise.all([
    finnhub.getQuote(symbol),
    finnhub.getCandles(symbol, "D", oneYearAgo, nowSec),
    finnhub.getCandles(symbol, "5", tenHoursAgo, nowSec),
    finnhub.getRecentNews(symbol)
  ]);

  if (!quote || !quote.c || dailyCandles.s !== "ok" || intradayCandles.s !== "ok") {
    return null;
  }

  const dailyVolumes = (dailyCandles.v || []).slice(-40);
  const avg30Volume = average(dailyVolumes.slice(-30));
  const currentVolume = (intradayCandles.v || []).slice(-1)[0] || 0;

  const closes = dailyCandles.c || [];
  const high52 = Math.max(...(dailyCandles.h || [quote.c]));
  const low52 = Math.min(...(dailyCandles.l || [quote.c]));
  const rsi = calcRsi(closes.slice(-100), 14);

  const triggeredSignals = [];
  if (avg30Volume > 0 && currentVolume > avg30Volume * 3) {
    triggeredSignals.push("UNUSUAL_VOLUME");
  }
  if (quote.c >= high52 || quote.c <= low52) {
    triggeredSignals.push("BREAKOUT_52W");
  }
  if (rsi !== null && (rsi >= 75 || rsi <= 25)) {
    triggeredSignals.push("EXTREME_RSI");
  }
  if (news.length > 0) {
    triggeredSignals.push("NEWS_CATALYST");
  }

  if (triggeredSignals.length < 2) {
    return null;
  }

  return {
    symbol,
    company: item.description,
    price: quote.c,
    changePct: quote.dp || 0,
    triggeredSignals,
    confidence: signalConfidence(triggeredSignals, quote),
    detail: {
      avg30Volume: Number(avg30Volume.toFixed(2)),
      currentVolume,
      rsi: rsi === null ? null : Number(rsi.toFixed(2)),
      high52: Number(high52.toFixed(4)),
      low52: Number(low52.toFixed(4)),
      recentNewsCount: news.length
    }
  };
}

function isDuplicateAlert(symbol) {
  const state = getState();
  const cutoff = nowIsrael().minus({ minutes: 90 });
  return state.pendingAlerts.some((a) => {
    if (a.symbol !== symbol) {
      return false;
    }
    const t = DateTime.fromISO(a.createdAt);
    return t > cutoff;
  });
}

async function processSignal(signal) {
  if (isDuplicateAlert(signal.symbol)) {
    return;
  }

  const result = executeSignalTrade(signal);
  appendScanLog({
    ts: nowIsrael().toISO(),
    level: "info",
    message: "auto-trade decision",
    symbol: signal.symbol,
    result
  });
}

async function worker(items, startIdx, step, results) {
  for (let i = startIdx; i < items.length; i += step) {
    try {
      const signal = await analyzeSymbol(items[i]);
      if (signal) {
        results.push(signal);
      }
    } catch (error) {
      appendScanLog({
        ts: nowIsrael().toISO(),
        level: "error",
        symbol: items[i].symbol,
        message: error.message
      });
    }
  }
}

async function runScan(reason = "SCHEDULED") {
  if (scannerBusy) {
    return { skipped: true, reason: "scanner busy" };
  }
  if (!isUsMarketOpen()) {
    return { skipped: true, reason: "market closed" };
  }

  scannerBusy = true;
  const startedAt = nowIsrael().toISO();

  try {
    const symbols = await loadSymbols();
    const hits = [];
    const workers = [];
    const count = Math.max(1, config.concurrentSymbolWorkers);

    for (let i = 0; i < count; i += 1) {
      workers.push(worker(symbols, i, count, hits));
    }
    await Promise.all(workers);

    for (const signal of hits) {
      await processSignal(signal);
    }

    appendScanLog({
      ts: nowIsrael().toISO(),
      level: "info",
      reason,
      scanned: symbols.length,
      hits: hits.length,
      startedAt
    });

    return {
      skipped: false,
      scanned: symbols.length,
      hits
    };
  } finally {
    scannerBusy = false;
  }
}

module.exports = {
  runScan
};
