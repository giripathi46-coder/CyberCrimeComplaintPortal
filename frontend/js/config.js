/**
 * Global Portal Configuration
 * Production deployments should set <meta name="api-base-url" content="https://your-backend.up.railway.app/api">
 * or configure vercel.json rewrites so /api/* proxies to the Railway backend.
 */
(function initConfig() {
  const metaEl = document.querySelector('meta[name="api-base-url"]');
  const metaApiUrl = metaEl ? metaEl.getAttribute('content')?.trim() : '';

  const hostname = window.location.hostname;
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';

  let apiBaseUrl = '/api';
  if (window.PORTAL_API_URL) {
    apiBaseUrl = String(window.PORTAL_API_URL).replace(/\/+$/, '');
  } else if (metaApiUrl) {
    apiBaseUrl = metaApiUrl.replace(/\/+$/, '');
  } else if (isLocalHost && window.location.port !== '5000') {
    apiBaseUrl = `${window.location.protocol}//${hostname}:5000/api`;
  }

  window.PORTAL_CONFIG = {
    API_BASE_URL: apiBaseUrl,
    CATEGORIES: [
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
    ],
    STATUSES: [
      'Submitted',
      'Pending',
      'Under Review',
      'Investigation',
      'Resolved',
      'Closed',
    ],
  };
})();
