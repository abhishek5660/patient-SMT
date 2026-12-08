// SMS is not connected yet. To add it, send the message from here with your SMS
// provider and return true; the queue alerts already call this for every stage.
const isSmsConfigured = () => false;

const sendSms = async () => false;

module.exports = { sendSms, isSmsConfigured };
