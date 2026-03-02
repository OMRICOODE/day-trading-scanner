const twilio = require("twilio");
const config = require("../config");

let client = null;

function hasTwilioConfig() {
  return Boolean(
    config.twilioAccountSid &&
      config.twilioAuthToken &&
      config.twilioWhatsappFrom &&
      config.twilioWhatsappTo
  );
}

function getClient() {
  if (!hasTwilioConfig()) {
    return null;
  }
  if (!client) {
    client = twilio(config.twilioAccountSid, config.twilioAuthToken);
  }
  return client;
}

async function sendWhatsapp(body) {
  if (config.demoMode) {
    return;
  }

  const twilioClient = getClient();
  if (!twilioClient) {
    console.warn("Twilio config missing. Message skipped.");
    return;
  }

  await twilioClient.messages.create({
    from: config.twilioWhatsappFrom,
    to: config.twilioWhatsappTo,
    body
  });
}

module.exports = {
  hasTwilioConfig,
  sendWhatsapp
};
