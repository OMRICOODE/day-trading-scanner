const path = require("path");
require("dotenv").config();

module.exports = {
  port: Number(process.env.PORT || 3000),
  timezone: "Asia/Jerusalem",
  marketTimezone: "America/New_York",
  demoMode: String(process.env.DEMO_MODE || "true").toLowerCase() === "true",

  finnhubApiKey: process.env.FINNHUB_API_KEY || "",
  finnhubBaseUrl: "https://finnhub.io/api/v1",

  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || "",
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || "",
  twilioWhatsappFrom: process.env.TWILIO_WHATSAPP_FROM || "",
  twilioWhatsappTo: process.env.TWILIO_WHATSAPP_TO || "",

  startingBalance: Number(process.env.STARTING_BALANCE || 100000),
  positionSizePct: Number(process.env.POSITION_SIZE_PCT || 10),
  scanEveryMinutes: Number(process.env.SCAN_EVERY_MINUTES || 5),
  maxSymbols: Number(process.env.MAX_SYMBOLS || 400),
  concurrentSymbolWorkers: Number(process.env.CONCURRENT_SYMBOL_WORKERS || 6),

  paths: {
    root: path.resolve(__dirname, ".."),
    dataDir: path.resolve(__dirname, "..", "data"),
    reportsDir: path.resolve(__dirname, "..", "reports"),
    publicDir: path.resolve(__dirname, "..", "public"),
    stateFile: path.resolve(__dirname, "..", "data", "state.json"),
    scanLogFile: path.resolve(__dirname, "..", "data", "scan-log.json")
  }
};
