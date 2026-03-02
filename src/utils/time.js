const { DateTime } = require("luxon");
const config = require("../config");

function nowIsrael() {
  return DateTime.now().setZone(config.timezone);
}

function nowMarketTz() {
  return DateTime.now().setZone(config.marketTimezone);
}

function toIsraelIso(value) {
  return DateTime.fromISO(value, { zone: "utc" }).setZone(config.timezone).toFormat("dd-MM-yyyy HH:mm:ss");
}

function isUsMarketOpen() {
  const ny = nowMarketTz();
  if (ny.weekday > 5) {
    return false;
  }
  const minutes = ny.hour * 60 + ny.minute;
  const open = 9 * 60 + 30;
  const close = 16 * 60;
  return minutes >= open && minutes < close;
}

function todayLabelIsrael() {
  return nowIsrael().toFormat("dd-MM-yyyy");
}

module.exports = {
  nowIsrael,
  nowMarketTz,
  toIsraelIso,
  isUsMarketOpen,
  todayLabelIsrael
};
