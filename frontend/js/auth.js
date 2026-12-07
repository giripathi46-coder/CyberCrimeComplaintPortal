(function initAuth() {
  const { TOKEN_KEY, USER_KEY, getRootPrefix, getToken, apiRequest } = window.PortalAPI;
  const { escapeHtml, showToast, confirmDialog, setButtonLoading, showFormError, refreshIcons } = window.PortalUI;

  function saveSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getRoleHomeUrl(role) {
    const prefix = getRootPrefix();
    if (role === 'admin') return `${prefix}admin/dashboard.html`;
    if (role === 'officer') return `${prefix}officer/dashboard.html`;
    return `${prefix}dashboard.html`;
  }

  function redirectToRoleHome(role) {
    window.location.href = getRoleHomeUrl(role);
  }

  async function requireAuth(allowedRoles = []) {
    const token = getToken();
    const prefix = getRootPrefix();

    if (!token) {
      window.location.href = `${prefix}login.html`;
      return null;
    }

    try {
      const res = await apiRequest('/auth/profile');
      const user = res.data.user;
      localStorage.setItem(USER_KEY, JSON.stringify(user));

      if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
        showToast('Access denied for this section. Redirecting to your dashboard.', 'warning');
        setTimeout(() => redirectToRoleHome(user.role), 700);
        return null;
      }

      return user;
    } catch {
      clearSession();
      window.location.href = `${prefix}login.html`;
      return null;
    }
  }

  function getNavItems(role) {
    const prefix = getRootPrefix();
    if (role === 'admin') {
      return [
        { id: 'admin-dashboard', label: 'Dashboard', icon: 'layout-dashboard', href: `${prefix}admin/dashboard.html` },
        { id: 'admin-complaints', label: 'All Complaints', icon: 'folder-kanban', href: `${prefix}admin/complaints.html` },
        { id: 'admin-officers', label: 'Manage Officers', icon: 'shield-check', href: `${prefix}admin/officers.html` },
        { id: 'admin-users', label: 'Registered Citizens', icon: 'users', href: `${prefix}admin/users.html` },
        { id: 'admin-reports', label: 'Reports & Analytics', icon: 'bar-chart-3', href: `${prefix}admin/reports.html` },
        { id: 'profile', label: 'My Profile', icon: 'user-cog', href: `${prefix}profile.html` },
      ];
    }

    if (role === 'officer') {
      return [
        { id: 'officer-dashboard', label: 'Officer Dashboard', icon: 'layout-dashboard', href: `${prefix}officer/dashboard.html` },
        { id: 'officer-complaints', label: 'Assigned Cases', icon: 'briefcase', href: `${prefix}officer/complaints.html` },
        { id: 'profile', label: 'My Profile', icon: 'user-cog', href: `${prefix}profile.html` },
      ];
    }

    return [
      { id: 'citizen-dashboard', label: 'Dashboard', icon: 'layout-dashboard', href: `${prefix}dashboard.html` },
      { id: 'submit-complaint', label: 'Report Cybercrime', icon: 'file-plus-2', href: `${prefix}submit-complaint.html` },
      { id: 'my-complaints', label: 'My Complaints', icon: 'folder-search', href: `${prefix}my-complaints.html` },
      { id: 'profile', label: 'Profile & Security', icon: 'user-cog', href: `${prefix}profile.html` },
    ];
  }

  function renderAppShell(user, { activeNav, pageTitle }) {
    const prefix = getRootPrefix();
    const navItems = getNavItems(user.role);
    const initials = (user.full_name || 'U')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');

    const roleLabel =
      user.role === 'admin'
        ? 'Administrator Console'
        : user.role === 'officer'
          ? `Officer (${user.badge_number || 'Unit'})`
          : 'Citizen Portal';

    const sidebarEl = document.getElementById('app-sidebar');
    if (sidebarEl) {
      sidebarEl.innerHTML = `
        <div class="sidebar-header">
          <a href="${getRoleHomeUrl(user.role)}" class="brand">
            <div class="brand-icon">
              <i data-lucide="shield-alert" style="width:22px;height:22px;"></i>
            </div>
            <div class="brand-text">
              <span class="brand-title">CyberShield Portal</span>
              <span class="brand-subtitle">Cyber Crime Unit</span>
            </div>
          </a>
        </div>
        <div class="sidebar-role-pill">
          <i data-lucide="badge-check" style="width:14px;height:14px;"></i>
          <span>${escapeHtml(roleLabel)}</span>
        </div>
        <nav class="sidebar-nav" aria-label="Portal Navigation">
          ${navItems
            .map(
              (item) => `
              <a href="${item.href}" class="sidebar-link ${activeNav === item.id ? 'active' : ''}">
                <i data-lucide="${item.icon}" style="width:18px;height:18px;"></i>
                <span>${escapeHtml(item.label)}</span>
              </a>`
            )
            .join('')}
        </nav>
        <div class="sidebar-footer">
          <button type="button" id="logout-btn" class="btn btn-outline-light btn-block">
            <i data-lucide="log-out" style="width:16px;height:16px;"></i>
            Sign Out
          </button>
        </div>
      `;
    }

    const topbarEl = document.getElementById('app-topbar');
    if (topbarEl) {
      topbarEl.innerHTML = `
        <div class="topbar-left">
          <button type="button" id="mobile-menu-toggle" class="mobile-menu-btn" aria-label="Toggle Menu">
            <i data-lucide="menu" style="width:20px;height:20px;"></i>
          </button>
          <h1 class="page-title">${escapeHtml(pageTitle)}</h1>
        </div>
        <div class="topbar-user">
          <a href="${prefix}profile.html" class="topbar-user" style="color:inherit;">
            <div class="user-avatar">${escapeHtml(initials)}</div>
            <div class="user-meta">
              <span class="user-meta-name">${escapeHtml(user.full_name)}</span>
              <span class="user-meta-role">${escapeHtml(user.role)}</span>
            </div>
          </a>
        </div>
      `;
    }

    const backdrop = document.getElementById('sidebar-backdrop');
    const toggleBtn = document.getElementById('mobile-menu-toggle');
    if (toggleBtn && sidebarEl && backdrop) {
      toggleBtn.onclick = () => {
        sidebarEl.classList.toggle('open');
        backdrop.classList.toggle('open');
      };
      backdrop.onclick = () => {
        sidebarEl.classList.remove('open');
        backdrop.classList.remove('open');
      };
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        const confirmed = await confirmDialog({
          title: 'Sign Out',
          message: 'Are you sure you want to log out of the Cyber Crime Complaint Portal?',
          confirmText: 'Sign Out',
          danger: true,
        });
        if (confirmed) {
          clearSession();
          window.location.href = `${prefix}login.html`;
        }
      };
    }

    refreshIcons();
  }

  function initLoginPage() {
    const existingUser = getStoredUser();
    if (getToken() && existingUser) {
      redirectToRoleHome(existingUser.role);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === '1') {
      showToast('Your session has expired. Please sign in again.', 'warning');
    }

    const form = document.getElementById('login-form');
    const errorEl = document.getElementById('login-error');
    const submitBtn = document.getElementById('login-submit-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(errorEl, '');

      const email = form.email.value.trim();
      const password = form.password.value;

      if (!email || !password) {
        showFormError(errorEl, 'Please enter both your email address and password.');
        return;
      }

      setButtonLoading(submitBtn, true, 'Signing in...');
      try {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          skipAuthRedirect: true,
          body: { email, password },
        });

        saveSession(res.data.token, res.data.user);
        showToast(`Welcome back, ${res.data.user.full_name}`, 'success');
        setTimeout(() => redirectToRoleHome(res.data.user.role), 400);
      } catch (err) {
        showFormError(errorEl, err.message);
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  function initRegisterPage() {
    const existingUser = getStoredUser();
    if (getToken() && existingUser) {
      redirectToRoleHome(existingUser.role);
      return;
    }

    const form = document.getElementById('register-form');
    const errorEl = document.getElementById('register-error');
    const submitBtn = document.getElementById('register-submit-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(errorEl, '');

      const full_name = form.full_name.value.trim();
      const email = form.email.value.trim();
      const mobile = form.mobile.value.trim();
      const password = form.password.value;
      const confirm_password = form.confirm_password.value;

      if (password !== confirm_password) {
        showFormError(errorEl, 'Password and Confirm Password do not match.');
        return;
      }

      setButtonLoading(submitBtn, true, 'Creating Account...');
      try {
        const res = await apiRequest('/auth/register', {
          method: 'POST',
          skipAuthRedirect: true,
          body: { full_name, email, mobile, password, confirm_password },
        });

        saveSession(res.data.token, res.data.user);
        showToast('Account registered successfully!', 'success');
        setTimeout(() => redirectToRoleHome(res.data.user.role), 500);
      } catch (err) {
        showFormError(errorEl, err.message);
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  window.PortalAuth = {
    saveSession,
    clearSession,
    getStoredUser,
    getRoleHomeUrl,
    redirectToRoleHome,
    requireAuth,
    renderAppShell,
    initLoginPage,
    initRegisterPage,
  };
})();
