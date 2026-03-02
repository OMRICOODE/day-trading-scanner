# Day Trading Scanner (Paper Trading)

Node.js + Express system that scans US stocks from Finnhub every 5 minutes during US market hours and automatically executes paper trades when signals trigger.

## Features implemented

- US stock scanner via Finnhub symbol list
- Signal engine (alert only when at least 2 conditions trigger):
  - Unusual volume: current intraday candle volume > 3x average 30-day daily volume
  - Breakout: price at/above 52-week high or at/below 52-week low
  - Extreme RSI: RSI >= 75 or <= 25
  - News catalyst: company news in last 2 hours
- Time handling:
  - Internal display/logging in `Asia/Jerusalem`
  - Market open/close logic based on `America/New_York` session (auto-DST handling)
- Paper trading engine:
  - Starting balance $100,000
  - Auto entry at signal price (no manual approval)
  - Auto SL -2%, TP +4%
  - Live position monitoring and automatic close
- Dashboard at `/` with:
  - virtual balance, open positions with P&L, closed history, auto-executed signals, win rate
- Daily report generator:
  - `reports/report_DD-MM-YYYY.html`
  - `reports/index.html` summary across all days

## Project structure

- `src/server.js` - Express server and API routes
- `src/services/scannerService.js` - stock scanning + signal detection
- `src/services/paperTradingService.js` - virtual portfolio and trade lifecycle
- `src/services/schedulerService.js` - cron schedules for scan/monitor/report
- `src/services/reportService.js` - HTML report generation
- `public/index.html` - dashboard page
- `data/state.json` - persisted scanner/trading state
- `data/scan-log.json` - rolling scan logs
- `reports/` - generated daily reports

## Setup

1. Copy `.env.example` to `.env`
2. Fill in:
   - `FINNHUB_API_KEY`
   - `DEMO_MODE=true` (default)
3. Install dependencies:
   - `npm install`
4. Start:
   - `npm start`
5. Open dashboard:
   - `http://localhost:3000`

## API endpoints

- `GET /health`
- `GET /api/portfolio`
- `POST /api/scan/run` (manual scan)
- `POST /api/reports/generate` (manual report trigger)

## Notes

- Scanning *all* US stocks every 5 minutes can hit Finnhub rate limits depending on your plan.
- Tune these env vars to stay within API limits:
  - `MAX_SYMBOLS`
  - `CONCURRENT_SYMBOL_WORKERS`
- In demo mode, WhatsApp sending and approval flow are disabled completely.
- This system is paper trading only. No broker integration is used.
