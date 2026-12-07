(function initApi() {
  const TOKEN_KEY = 'cyber_portal_token';
  const USER_KEY = 'cyber_portal_user';

  function getRootPrefix() {
    const path = window.location.pathname;
    if (path.includes('/admin/') || path.includes('/officer/')) {
      return '../';
    }
    return './';
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  async function apiRequest(endpoint, options = {}) {
    const baseUrl = window.PORTAL_CONFIG.API_BASE_URL;
    const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const isFormData = options.body instanceof FormData;
    if (!isFormData && options.body && typeof options.body === 'object') {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }

    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
    } catch (networkErr) {
      throw new Error('Unable to reach the server. Please check your connection and try again.');
    }

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : { success: response.ok, message: await response.text() };

    if (response.status === 401 && !options.skipAuthRedirect) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.location.href = `${getRootPrefix()}login.html?expired=1`;
      throw new Error(payload.message || 'Session expired. Please log in again.');
    }

    if (!response.ok || payload.success === false) {
      const err = new Error(payload.message || `Request failed with status ${response.status}`);
      err.status = response.status;
      err.details = payload.errors || null;
      throw err;
    }

    return payload;
  }

  async function apiDownloadBlob(endpoint) {
    const baseUrl = window.PORTAL_CONFIG.API_BASE_URL;
    const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const token = getToken();

    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      let msg = 'Failed to retrieve file.';
      try {
        const json = await response.json();
        msg = json.message || msg;
      } catch {
        // ignore parse error
      }
      throw new Error(msg);
    }

    const blob = await response.blob();
    return {
      blob,
      mimeType: response.headers.get('content-type') || blob.type,
    };
  }

  window.PortalAPI = {
    TOKEN_KEY,
    USER_KEY,
    getRootPrefix,
    getToken,
    apiRequest,
    apiDownloadBlob,
  };
})();
