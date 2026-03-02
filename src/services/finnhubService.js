const axios = require("axios");
const { DateTime } = require("luxon");
const config = require("../config");

const client = axios.create({
  baseURL: config.finnhubBaseUrl,
  timeout: 25000
});

function withToken(params = {}) {
  return { ...params, token: config.finnhubApiKey };
}

async function request(path, params = {}) {
  if (!config.finnhubApiKey) {
    throw new Error("FINNHUB_API_KEY is missing.");
  }
  const { data } = await client.get(path, { params: withToken(params) });
  return data;
}

async function getUsSymbols() {
  const data = await request("/stock/symbol", { exchange: "US" });
  return data
    .filter((s) => s.type === "Common Stock" || s.type === "ADR")
    .filter((s) => s.symbol && !s.symbol.includes("."))
    .map((s) => ({ symbol: s.symbol, description: s.description || s.symbol }));
}

async function getQuote(symbol) {
  return request("/quote", { symbol });
}

async function getCandles(symbol, resolution, fromTs, toTs) {
  return request("/stock/candle", {
    symbol,
    resolution,
    from: fromTs,
    to: toTs
  });
}

async function getRecentNews(symbol) {
  const now = DateTime.utc();
  const from = now.minus({ days: 2 }).toFormat("yyyy-MM-dd");
  const to = now.toFormat("yyyy-MM-dd");
  const news = await request("/company-news", {
    symbol,
    from,
    to
  });
  const cutoff = now.minus({ hours: 2 }).toSeconds();
  return news.filter((item) => item.datetime >= cutoff);
}

module.exports = {
  getUsSymbols,
  getQuote,
  getCandles,
  getRecentNews
};
