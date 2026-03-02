const fs = require("fs");
const path = require("path");
const { DateTime } = require("luxon");
const config = require("../config");
const { nowIsrael, toIsraelIso, todayLabelIsrael } = require("../utils/time");
const { getState, saveState } = require("./stateService");

function fmtMoney(v) {
  return Number(v || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function fmtPct(v) {
  return `${Number(v || 0).toFixed(2)}%`;
}

function chartPoints(equityCurve) {
  if (!equityCurve.length) {
    return "";
  }
  const values = equityCurve.map((p) => p.equity);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = 780;
  const height = 220;
  const pad = 20;
  const span = Math.max(1, max - min);

  return equityCurve
    .map((point, i) => {
      const x = pad + (i / Math.max(1, equityCurve.length - 1)) * (width - pad * 2);
      const y = height - pad - ((point.equity - min) / span) * (height - pad * 2);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

function writeIndex(reportsIndexRows) {
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Trading Reports Index</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
    th { background: #f4f4f4; }
    a { color: #0d57d9; text-decoration: none; }
  </style>
</head>
<body>
  <h1>All Daily Reports</h1>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Starting Balance</th>
        <th>Ending Balance</th>
        <th>Day P/L</th>
        <th>Win Rate</th>
        <th>Trades</th>
        <th>File</th>
      </tr>
    </thead>
    <tbody>
      ${reportsIndexRows
        .map(
          (r) => `<tr>
        <td>${r.date}</td>
        <td>${fmtMoney(r.startingBalance)}</td>
        <td>${fmtMoney(r.endingBalance)}</td>
        <td>${fmtMoney(r.dayPnl)} (${fmtPct(r.dayPnlPct)})</td>
        <td>${fmtPct(r.winRate)}</td>
        <td>${r.trades}</td>
        <td><a href="./${r.fileName}">${r.fileName}</a></td>
      </tr>`
        )
        .join("\n")}
    </tbody>
  </table>
</body>
</html>`;

  fs.writeFileSync(path.join(config.paths.reportsDir, "index.html"), html, "utf-8");
}

function generateDailyReport() {
  if (!fs.existsSync(config.paths.reportsDir)) {
    fs.mkdirSync(config.paths.reportsDir, { recursive: true });
  }

  const state = getState();
  const dateLabel = todayLabelIsrael();
  if (state.lastReportDate === dateLabel) {
    return null;
  }

  const todayStart = nowIsrael().startOf("day");
  const todayEnd = nowIsrael().endOf("day");

  const trades = state.closedTrades.filter((t) => {
    const closedAt = DateTime.fromISO(t.closedAt).setZone(config.timezone);
    return closedAt >= todayStart && closedAt <= todayEnd;
  });

  const startingBalance = state.dailySnapshots.length
    ? state.dailySnapshots[state.dailySnapshots.length - 1].endingBalance
    : state.startingBalance;
  const endingBalance =
    state.cash +
    state.openPositions.reduce((sum, p) => sum + p.currentPrice * p.shares, 0);
  const dayPnl = endingBalance - startingBalance;
  const dayPnlPct = startingBalance ? (dayPnl / startingBalance) * 100 : 0;
  const wins = trades.filter((t) => t.pnl > 0).length;
  const winRate = trades.length ? (wins / trades.length) * 100 : 0;
  const bestTrade = trades.length ? [...trades].sort((a, b) => b.pnl - a.pnl)[0] : null;
  const worstTrade = trades.length ? [...trades].sort((a, b) => a.pnl - b.pnl)[0] : null;

  const fileName = `report_${dateLabel}.html`;
  const rows = trades
    .map(
      (t) => `<tr>
    <td>${t.symbol}</td>
    <td>${t.entryPrice.toFixed(2)}</td>
    <td>${t.exitPrice.toFixed(2)}</td>
    <td>${t.shares}</td>
    <td>${fmtMoney(t.pnl)}</td>
    <td>${fmtPct(t.pnlPct)}</td>
    <td>${t.signals.join(", ")}</td>
    <td>${t.durationMinutes} min</td>
  </tr>`
    )
    .join("\n");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Daily Report ${dateLabel}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #222; }
    h1, h2 { margin-bottom: 8px; }
    .card { border: 1px solid #ddd; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 14px; }
    th { background: #f8f8f8; }
  </style>
</head>
<body>
  <h1>Daily Trading Report - ${dateLabel}</h1>
  <div class="card">
    <h2>Summary</h2>
    <p>Date: ${dateLabel}</p>
    <p>Starting balance: ${fmtMoney(startingBalance)}</p>
    <p>Ending balance: ${fmtMoney(endingBalance)}</p>
    <p>Total P/L: ${fmtMoney(dayPnl)} (${fmtPct(dayPnlPct)})</p>
    <p>Trades taken: ${trades.length}</p>
    <p>Win rate: ${fmtPct(winRate)}</p>
  </div>

  <div class="card">
    <h2>Trades Table</h2>
    <table>
      <thead>
        <tr>
          <th>Ticker</th>
          <th>Entry Price</th>
          <th>Exit Price</th>
          <th>Shares</th>
          <th>P&L $</th>
          <th>P&L %</th>
          <th>Signals</th>
          <th>Duration</th>
        </tr>
      </thead>
      <tbody>${rows || '<tr><td colspan="8">No closed trades today.</td></tr>'}</tbody>
    </table>
  </div>

  <div class="card">
    <h2>Best Trade Of The Day</h2>
    <p>${
      bestTrade
        ? `${bestTrade.symbol} | Profit ${fmtMoney(bestTrade.pnl)} | Signals: ${bestTrade.signals.join(", ")}`
        : "No best trade available."
    }</p>
  </div>

  <div class="card">
    <h2>Worst Trade Of The Day</h2>
    <p>${
      worstTrade
        ? `${worstTrade.symbol} | Loss ${fmtMoney(worstTrade.pnl)} | Outcome: ${worstTrade.reason}`
        : "No worst trade available."
    }</p>
  </div>

  <div class="card">
    <h2>Running Total</h2>
    <svg width="800" height="240" viewBox="0 0 800 240" style="border:1px solid #ddd;">
      <polyline fill="none" stroke="#0d57d9" stroke-width="2" points="${chartPoints(state.equityCurve)}"></polyline>
    </svg>
    <p>Starting capital: ${fmtMoney(state.startingBalance)} | Current total: ${fmtMoney(endingBalance)}</p>
  </div>

  <p>Generated at: ${toIsraelIso(new Date().toISOString())} (Israel time)</p>
</body>
</html>`;

  fs.writeFileSync(path.join(config.paths.reportsDir, fileName), html, "utf-8");

  state.dailySnapshots.push({
    date: dateLabel,
    startingBalance: Number(startingBalance.toFixed(2)),
    endingBalance: Number(endingBalance.toFixed(2)),
    dayPnl: Number(dayPnl.toFixed(2)),
    dayPnlPct: Number(dayPnlPct.toFixed(2)),
    winRate: Number(winRate.toFixed(2)),
    trades: trades.length,
    fileName
  });
  state.lastReportDate = dateLabel;
  saveState(state);

  writeIndex(state.dailySnapshots);
  return fileName;
}

module.exports = {
  generateDailyReport
};
