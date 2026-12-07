const COMPLAINT_CATEGORIES = [
  'Online Financial Fraud',
  'UPI Fraud',
  'Credit/Debit Card Fraud',
  'Phishing',
  'Social Media Fraud',
  'Identity Theft',
  'Cyber Bullying',
  'Hacking',
  'Email Fraud',
  'Job Scam',
  'Investment Scam',
  'Other Cyber Crimes',
];

const COMPLAINT_STATUSES = [
  'Submitted',
  'Pending',
  'Under Review',
  'Investigation',
  'Resolved',
  'Closed',
];

/**
 * Strips dangerous HTML/script tags and control characters from plain text inputs
 * to provide defense-in-depth XSS protection alongside frontend escaping.
 */
function sanitizeString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes optional string fields: preserves non-empty strings, returns NULL only when genuinely empty.
 */
function optionalString(value) {
  return sanitizeString(value);
}

/**
 * Normalizes optional decimal financial loss values.
 * Returns NULL when genuinely omitted or empty; returns fixed number when provided (including 0).
 */
function optionalDecimal(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (str === '') return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) {
    return NaN;
  }
  return Number(num.toFixed(2));
}

module.exports = {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  sanitizeString,
  optionalString,
  optionalDecimal,
};
