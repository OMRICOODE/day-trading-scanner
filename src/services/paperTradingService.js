const { v4: uuidv4 } = require("uuid");
const config = require("../config");
const { nowIsrael } = require("../utils/time");
const { getState, saveState } = require("./stateService");

function portfolioValue(state) {
  const openValue = state.openPositions.reduce((sum, p) => sum + p.currentPrice * p.shares, 0);
  return state.cash + openValue;
}

function addPendingAlert(alert) {
  const state = getState();
  state.pendingAlerts.push(alert);
  saveState(state);
}

function isSymbolInOpenPosition(state, symbol) {
  return state.openPositions.some((p) => p.symbol === symbol);
}

function markAlertStatus(alertId, status) {
  const state = getState();
  const target = state.pendingAlerts.find((a) => a.id === alertId);
  if (!target) {
    return null;
  }
  target.status = status;
  target.updatedAt = nowIsrael().toISO();
  saveState(state);
  return target;
}

function approveAlertAndOpenTrade(alertId) {
  const state = getState();
  const alert = state.pendingAlerts.find((a) => a.id === alertId);
  if (!alert) {
    throw new Error("Alert not found.");
  }
  if (alert.status === "APPROVED") {
    return { alert, position: null, message: "Already approved." };
  }
  if (alert.status === "SKIPPED") {
    return { alert, position: null, message: "Alert already skipped." };
  }

  const allocation = state.cash * (config.positionSizePct / 100);
  const shares = Math.floor(allocation / alert.price);
  if (shares <= 0) {
    throw new Error("Not enough cash to allocate shares.");
  }

  const cost = shares * alert.price;
  state.cash -= cost;

  const position = {
    id: uuidv4(),
    alertId: alert.id,
    symbol: alert.symbol,
    company: alert.company,
    shares,
    entryPrice: alert.price,
    currentPrice: alert.price,
    stopLoss: Number((alert.price * 0.98).toFixed(4)),
    takeProfit: Number((alert.price * 1.04).toFixed(4)),
    openedAt: nowIsrael().toISO(),
    updatedAt: nowIsrael().toISO(),
    signals: alert.signals,
    confidence: alert.confidence
  };

  alert.status = "APPROVED";
  alert.updatedAt = nowIsrael().toISO();
  state.openPositions.push(position);
  saveState(state);
  return { alert, position, message: "Trade opened." };
}

function executeSignalTrade(signal) {
  const state = getState();
  if (isSymbolInOpenPosition(state, signal.symbol)) {
    return { executed: false, reason: "position already open" };
  }

  const alert = createAlertFromSignal(signal);
  alert.status = "AUTO_EXECUTED";
  state.pendingAlerts.push(alert);

  const allocation = state.cash * (config.positionSizePct / 100);
  const shares = Math.floor(allocation / alert.price);
  if (shares <= 0) {
    return { executed: false, reason: "insufficient cash" };
  }

  const cost = shares * alert.price;
  state.cash -= cost;

  const position = {
    id: uuidv4(),
    alertId: alert.id,
    symbol: alert.symbol,
    company: alert.company,
    shares,
    entryPrice: alert.price,
    currentPrice: alert.price,
    stopLoss: Number((alert.price * 0.98).toFixed(4)),
    takeProfit: Number((alert.price * 1.04).toFixed(4)),
    openedAt: nowIsrael().toISO(),
    updatedAt: nowIsrael().toISO(),
    signals: alert.signals,
    confidence: alert.confidence
  };

  state.openPositions.push(position);
  saveState(state);
  return { executed: true, alert, position };
}

function skipAlert(alertId) {
  const alert = markAlertStatus(alertId, "SKIPPED");
  if (!alert) {
    throw new Error("Alert not found.");
  }
  return alert;
}

function closePosition(state, position, exitPrice, reason) {
  const exitValue = exitPrice * position.shares;
  state.cash += exitValue;
  const pnl = (exitPrice - position.entryPrice) * position.shares;
  const pnlPct = ((exitPrice - position.entryPrice) / position.entryPrice) * 100;

  state.closedTrades.push({
    id: position.id,
    symbol: position.symbol,
    company: position.company,
    shares: position.shares,
    entryPrice: position.entryPrice,
    exitPrice,
    pnl: Number(pnl.toFixed(2)),
    pnlPct: Number(pnlPct.toFixed(2)),
    openedAt: position.openedAt,
    closedAt: nowIsrael().toISO(),
    durationMinutes: Math.max(
      1,
      Math.round((new Date().getTime() - new Date(position.openedAt).getTime()) / 60000)
    ),
    reason,
    signals: position.signals,
    confidence: position.confidence
  });
}

function updateOpenPositions(latestPricesBySymbol) {
  const state = getState();
  const remaining = [];

  for (const position of state.openPositions) {
    const latest = latestPricesBySymbol[position.symbol];
    if (!latest || !latest.price) {
      remaining.push(position);
      continue;
    }

    position.currentPrice = latest.price;
    position.updatedAt = nowIsrael().toISO();

    if (latest.price <= position.stopLoss) {
      closePosition(state, position, latest.price, "STOP_LOSS");
      continue;
    }
    if (latest.price >= position.takeProfit) {
      closePosition(state, position, latest.price, "TAKE_PROFIT");
      continue;
    }

    remaining.push(position);
  }

  state.openPositions = remaining;
  state.equityCurve.push({
    ts: nowIsrael().toISO(),
    equity: Number(portfolioValue(state).toFixed(2))
  });
  state.equityCurve = state.equityCurve.slice(-20000);
  saveState(state);
  return state;
}

function getPortfolioSnapshot() {
  const state = getState();
  const wins = state.closedTrades.filter((t) => t.pnl > 0).length;
  const totalClosed = state.closedTrades.length;
  const winRate = totalClosed ? (wins / totalClosed) * 100 : 0;
  const totalValue = portfolioValue(state);
  const totalReturnPct = ((totalValue - state.startingBalance) / state.startingBalance) * 100;

  const openPositions = state.openPositions.map((p) => {
    const pnl = (p.currentPrice - p.entryPrice) * p.shares;
    const pnlPct = ((p.currentPrice - p.entryPrice) / p.entryPrice) * 100;
    return {
      ...p,
      pnl: Number(pnl.toFixed(2)),
      pnlPct: Number(pnlPct.toFixed(2))
    };
  });

  const sortedClosed = [...state.closedTrades].sort(
    (a, b) => new Date(b.closedAt).getTime() - new Date(a.closedAt).getTime()
  );

  return {
    balance: Number(state.cash.toFixed(2)),
    totalValue: Number(totalValue.toFixed(2)),
    totalReturnPct: Number(totalReturnPct.toFixed(2)),
    winRate: Number(winRate.toFixed(2)),
    openPositions,
    closedTrades: sortedClosed,
    pendingAlerts: state.pendingAlerts
  };
}

function createAlertFromSignal(signal) {
  return {
    id: uuidv4().split("-")[0].toUpperCase(),
    symbol: signal.symbol,
    company: signal.company,
    price: signal.price,
    changePct: signal.changePct,
    signals: signal.triggeredSignals,
    confidence: signal.confidence,
    suggestedEntry: signal.price,
    stopLoss: Number((signal.price * 0.98).toFixed(4)),
    takeProfit: Number((signal.price * 1.04).toFixed(4)),
    createdAt: nowIsrael().toISO(),
    updatedAt: nowIsrael().toISO(),
    status: "PENDING"
  };
}

module.exports = {
  addPendingAlert,
  approveAlertAndOpenTrade,
  executeSignalTrade,
  skipAlert,
  updateOpenPositions,
  getPortfolioSnapshot,
  createAlertFromSignal
};
