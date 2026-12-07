const crypto = require('crypto');

/**
 * Generates a unique complaint ID matching format CC######## (e.g., CC12345678).
 */
function generateComplaintId() {
  const digits = crypto.randomInt(10000000, 99999999);
  return `CC${digits}`;
}

/**
 * Generates a unique officer badge number if not manually supplied.
 */
function generateBadgeNumber() {
  const digits = crypto.randomInt(1000, 9999);
  return `CCO-${digits}`;
}

module.exports = {
  generateComplaintId,
  generateBadgeNumber,
};
