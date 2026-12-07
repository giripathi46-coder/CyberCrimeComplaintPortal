(function initAdminModule() {
  const { apiRequest, apiDownloadBlob } = window.PortalAPI;
  const { requireAuth, renderAppShell } = window.PortalAuth;
  const {
    escapeHtml,
    showToast,
    confirmDialog,
    statusBadge,
    formatDate,
    formatCurrency,
    setButtonLoading,
    showFormError,
    refreshIcons,
  } = window.PortalUI;

  function renderBarChart(containerEl, items, labelKey, valueKey, emptyText) {
    if (!containerEl) return;
    if (!items || items.length === 0) {
      containerEl.innerHTML = `<p style="color:var(--text-muted);font-size:0.88rem;">${escapeHtml(emptyText)}</p>`;
      return;
    }
    const maxVal = Math.max(...items.map((i) => Number(i[valueKey] || 0)), 1);
    containerEl.innerHTML = `<div class="bar-chart-list">
      ${items
        .map((item) => {
          const val = Number(item[valueKey] || 0);
          const pct = Math.round((val / maxVal) * 100);
          return `
            <div class="bar-row">
              <div class="bar-row-head">
                <span>${escapeHtml(item[labelKey])}</span>
                <span>${val}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>`;
  }

  async function initAdminDashboard() {
    const user = await requireAuth(['admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'admin-dashboard', pageTitle: 'Admin Dashboard' });

    const statsEl = document.getElementById('admin-stats');
    const recentEl = document.getElementById('admin-recent-body');

    try {
      const res = await apiRequest('/admin/dashboard');
      const { summary, charts, recentComplaints } = res.data;

      statsEl.innerHTML = `
        <div class="stat-card">
          <div>
            <div class="stat-label">Total Complaints</div>
            <div class="stat-value">${summary.total_complaints}</div>
          </div>
          <div class="stat-icon stat-icon-navy"><i data-lucide="folder-kanban"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Pending Complaints</div>
            <div class="stat-value">${summary.pending_complaints}</div>
          </div>
          <div class="stat-icon stat-icon-amber"><i data-lucide="clock"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Under Review</div>
            <div class="stat-value">${summary.under_review_complaints + summary.investigation_complaints}</div>
          </div>
          <div class="stat-icon stat-icon-blue"><i data-lucide="search-check"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Resolved Complaints</div>
            <div class="stat-value">${summary.resolved_complaints}</div>
          </div>
          <div class="stat-icon stat-icon-green"><i data-lucide="check-circle-2"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Total Citizens</div>
            <div class="stat-value">${summary.total_citizens}</div>
          </div>
          <div class="stat-icon stat-icon-cyan"><i data-lucide="users"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Total Officers</div>
            <div class="stat-value">${summary.total_officers}</div>
          </div>
          <div class="stat-icon stat-icon-navy"><i data-lucide="shield-check"></i></div>
        </div>
      `;

      renderBarChart(document.getElementById('chart-category'), charts.byCategory, 'category', 'count', 'No complaint category data yet.');
      renderBarChart(document.getElementById('chart-status'), charts.byStatus, 'status', 'count', 'No status data yet.');
      renderBarChart(document.getElementById('chart-monthly'), charts.monthly, 'month', 'count', 'No monthly trend data yet.');

      if (!recentComplaints || recentComplaints.length === 0) {
        recentEl.innerHTML = `<tr><td colspan="7"><div class="empty-state"><h4>No complaints registered yet</h4></div></td></tr>`;
      } else {
        recentEl.innerHTML = recentComplaints
          .map(
            (c) => `
            <tr>
              <td><span class="mono-id">${escapeHtml(c.complaint_id)}</span></td>
              <td>${escapeHtml(c.title)}</td>
              <td>${escapeHtml(c.citizen_name)}</td>
              <td>${escapeHtml(c.category)}</td>
              <td>${escapeHtml(c.officer_name || 'Unassigned')}</td>
              <td>${statusBadge(c.status)}</td>
              <td>
                <a href="./complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-sm btn-primary">Manage</a>
              </td>
            </tr>
          `
          )
          .join('');
      }
      refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function initAdminComplaints() {
    const user = await requireAuth(['admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'admin-complaints', pageTitle: 'All Complaints' });

    const searchInput = document.getElementById('admin-filter-search');
    const categorySelect = document.getElementById('admin-filter-category');
    const statusSelect = document.getElementById('admin-filter-status');
    const sortSelect = document.getElementById('admin-filter-sort');
    const tbody = document.getElementById('admin-complaints-body');
    const paginationInfo = document.getElementById('admin-pagination-info');
    const prevBtn = document.getElementById('admin-prev-btn');
    const nextBtn = document.getElementById('admin-next-btn');

    categorySelect.innerHTML = `<option value="">All Categories</option>${window.PORTAL_CONFIG.CATEGORIES.map(
      (c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`
    ).join('')}`;
    statusSelect.innerHTML = `<option value="">All Statuses</option>${window.PORTAL_CONFIG.STATUSES.map(
      (s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`
    ).join('')}`;

    let currentPage = 1;

    async function load() {
      tbody.innerHTML = `<tr><td colspan="8"><div class="loading-state"><div class="spinner"></div><span>Loading complaints...</span></div></td></tr>`;
      const query = new URLSearchParams({
        search: searchInput.value.trim(),
        category: categorySelect.value,
        status: statusSelect.value,
        sort: sortSelect.value,
        page: String(currentPage),
        limit: '10',
      });

      try {
        const res = await apiRequest(`/admin/complaints?${query.toString()}`);
        const { complaints, pagination } = res.data;

        if (!complaints || complaints.length === 0) {
          tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><h4>No complaints match these filters</h4></div></td></tr>`;
        } else {
          tbody.innerHTML = complaints
            .map(
              (c) => `
              <tr>
                <td><span class="mono-id">${escapeHtml(c.complaint_id)}</span></td>
                <td>${escapeHtml(c.title)}</td>
                <td>${escapeHtml(c.citizen_name)}</td>
                <td>${escapeHtml(c.category)}</td>
                <td>${formatDate(c.created_at)}</td>
                <td>${escapeHtml(c.officer_name || 'Unassigned')}</td>
                <td>${statusBadge(c.status)}</td>
                <td>
                  <a href="./complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-sm btn-primary">Manage</a>
                </td>
              </tr>
            `
            )
            .join('');
        }

        paginationInfo.textContent = `Page ${pagination.page} of ${pagination.totalPages} (${pagination.total} total)`;
        prevBtn.disabled = pagination.page <= 1;
        nextBtn.disabled = pagination.page >= pagination.totalPages;
        refreshIcons();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    let timer;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        currentPage = 1;
        load();
      }, 300);
    });
    categorySelect.addEventListener('change', () => { currentPage = 1; load(); });
    statusSelect.addEventListener('change', () => { currentPage = 1; load(); });
    sortSelect.addEventListener('change', () => { currentPage = 1; load(); });
    prevBtn.addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; load(); } });
    nextBtn.addEventListener('click', () => { currentPage += 1; load(); });

    load();
  }

  async function initAdminComplaintDetails() {
    const user = await requireAuth(['admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'admin-complaints', pageTitle: 'Manage Complaint' });

    const params = new URLSearchParams(window.location.search);
    const complaintId = params.get('id');
    const container = document.getElementById('admin-complaint-details-container');

    if (!complaintId) {
      container.innerHTML = `<div class="card"><div class="empty-state"><h4>Missing Complaint ID</h4><a href="./complaints.html" class="btn btn-primary">Back to Complaints</a></div></div>`;
      return;
    }

    let officersList = [];
    try {
      const offRes = await apiRequest('/admin/officers');
      officersList = offRes.data.officers.filter((o) => o.is_active && o.status === 'active');
    } catch {
      officersList = [];
    }

    async function loadPage() {
      await window.CitizenPortal.renderSharedComplaintDetails({
        user,
        complaintId,
        containerEl: container,
        onLoaded: async (complaint, actionPanel) => {
          actionPanel.innerHTML = `
            <div class="card" style="margin-bottom:1.25rem;">
              <h3 style="margin-top:0;color:var(--navy-900);">Assign Cyber Crime Officer</h3>
              <form id="assign-officer-form">
                <div class="form-group">
                  <label class="form-label" for="assign-officer-select">Select Active Officer</label>
                  <select id="assign-officer-select" class="form-control" required>
                    <option value="">Choose an officer</option>
                    ${officersList
                      .map(
                        (o) => `<option value="${o.id}" ${complaint.assigned_officer_id === o.id ? 'selected' : ''}>${escapeHtml(o.full_name)} (${escapeHtml(o.badge_number)}) - ${o.assigned_count} cases</option>`
                      )
                      .join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="assign-notes">Assignment Notes (Optional)</label>
                  <input type="text" id="assign-notes" class="form-control" placeholder="e.g., Priority trace required">
                </div>
                <button type="submit" id="assign-officer-btn" class="btn btn-primary btn-block">Assign Officer</button>
              </form>
            </div>

            <div class="card">
              <h3 style="margin-top:0;color:var(--navy-900);">Update Status & Official Remarks</h3>
              <form id="admin-status-form">
                <div class="form-group">
                  <label class="form-label" for="admin-status-select">Status</label>
                  <select id="admin-status-select" class="form-control" required>
                    ${window.PORTAL_CONFIG.STATUSES.map(
                      (s) => `<option value="${escapeHtml(s)}" ${complaint.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`
                    ).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="admin-remarks">Official Remarks</label>
                  <textarea id="admin-remarks" class="form-control" rows="3" required placeholder="Enter official update or instructions..."></textarea>
                </div>
                <button type="submit" id="admin-status-btn" class="btn btn-cyan btn-block">Update Complaint Status</button>
              </form>
            </div>
          `;

          const assignForm = document.getElementById('assign-officer-form');
          const assignBtn = document.getElementById('assign-officer-btn');
          assignForm.onsubmit = async (e) => {
            e.preventDefault();
            setButtonLoading(assignBtn, true, 'Assigning...');
            try {
              await apiRequest(`/admin/complaints/${encodeURIComponent(complaintId)}/assign`, {
                method: 'POST',
                body: {
                  officer_id: Number(document.getElementById('assign-officer-select').value),
                  notes: document.getElementById('assign-notes').value.trim(),
                },
              });
              showToast('Officer assigned successfully.', 'success');
              await loadPage();
            } catch (err) {
              showToast(err.message, 'error');
            } finally {
              setButtonLoading(assignBtn, false);
            }
          };

          const statusForm = document.getElementById('admin-status-form');
          const statusBtn = document.getElementById('admin-status-btn');
          statusForm.onsubmit = async (e) => {
            e.preventDefault();
            setButtonLoading(statusBtn, true, 'Updating...');
            try {
              await apiRequest(`/admin/complaints/${encodeURIComponent(complaintId)}/status`, {
                method: 'PUT',
                body: {
                  status: document.getElementById('admin-status-select').value,
                  remarks: document.getElementById('admin-remarks').value.trim(),
                },
              });
              showToast('Complaint status updated.', 'success');
              await loadPage();
            } catch (err) {
              showToast(err.message, 'error');
            } finally {
              setButtonLoading(statusBtn, false);
            }
          };
        },
      });
    }

    try {
      await loadPage();
    } catch (err) {
      showToast(err.message, 'error');
      container.innerHTML = `<div class="card"><div class="empty-state"><h4>Error Loading Complaint</h4><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  async function initAdminOfficers() {
    const user = await requireAuth(['admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'admin-officers', pageTitle: 'Manage Cyber Crime Officers' });

    const tbody = document.getElementById('officers-table-body');
    const createForm = document.getElementById('create-officer-form');
    const createBtn = document.getElementById('create-officer-btn');
    const createError = document.getElementById('create-officer-error');

    async function loadOfficers() {
      tbody.innerHTML = `<tr><td colspan="7"><div class="loading-state"><div class="spinner"></div><span>Loading officers...</span></div></td></tr>`;
      try {
        const res = await apiRequest('/admin/officers');
        const officers = res.data.officers;

        if (!officers || officers.length === 0) {
          tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><h4>No officers registered yet</h4></div></td></tr>`;
          return;
        }

        tbody.innerHTML = officers
          .map(
            (o) => `
            <tr>
              <td><span class="mono-id">${escapeHtml(o.badge_number)}</span></td>
              <td>
                <strong>${escapeHtml(o.full_name)}</strong>
                <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(o.email)}</div>
              </td>
              <td>${escapeHtml(o.department)}<div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(o.designation)}</div></td>
              <td>${escapeHtml(o.specialization || 'General Cybercrime')}</td>
              <td>${o.assigned_count} assigned / ${o.resolved_count} resolved</td>
              <td><span class="badge ${o.status === 'active' && o.is_active ? 'badge-active' : 'badge-inactive'}">${escapeHtml(o.is_active ? o.status : 'disabled')}</span></td>
              <td>
                <select class="form-control officer-status-select" data-id="${o.id}" style="min-width:120px;padding:0.35rem 0.5rem;">
                  <option value="active" ${o.status === 'active' ? 'selected' : ''}>Active</option>
                  <option value="on_leave" ${o.status === 'on_leave' ? 'selected' : ''}>On Leave</option>
                  <option value="inactive" ${o.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                </select>
              </td>
            </tr>
          `
          )
          .join('');

        tbody.querySelectorAll('.officer-status-select').forEach((sel) => {
          sel.onchange = async () => {
            try {
              await apiRequest(`/admin/officers/${sel.dataset.id}`, {
                method: 'PUT',
                body: { status: sel.value, is_active: sel.value !== 'inactive' },
              });
              showToast('Officer status updated.', 'success');
              loadOfficers();
            } catch (err) {
              showToast(err.message, 'error');
            }
          };
        });
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    createForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(createError, '');
      setButtonLoading(createBtn, true, 'Creating Officer...');
      try {
        await apiRequest('/admin/officers', {
          method: 'POST',
          body: {
            full_name: createForm.full_name.value.trim(),
            email: createForm.email.value.trim(),
            mobile: createForm.mobile.value.trim(),
            password: createForm.password.value,
            badge_number: createForm.badge_number.value.trim(),
            department: createForm.department.value.trim(),
            designation: createForm.designation.value.trim(),
            specialization: createForm.specialization.value.trim(),
            jurisdiction: createForm.jurisdiction.value.trim(),
          },
        });
        createForm.reset();
        showToast('Officer account created successfully.', 'success');
        loadOfficers();
      } catch (err) {
        showFormError(createError, err.message);
      } finally {
        setButtonLoading(createBtn, false);
      }
    });

    loadOfficers();
  }

  async function initAdminUsers() {
    const user = await requireAuth(['admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'admin-users', pageTitle: 'Registered Citizens & Users' });

    const searchInput = document.getElementById('users-filter-search');
    const roleSelect = document.getElementById('users-filter-role');
    const tbody = document.getElementById('users-table-body');
    const paginationInfo = document.getElementById('users-pagination-info');
    const prevBtn = document.getElementById('users-prev-btn');
    const nextBtn = document.getElementById('users-next-btn');

    let currentPage = 1;

    async function loadUsers() {
      tbody.innerHTML = `<tr><td colspan="7"><div class="loading-state"><div class="spinner"></div><span>Loading users...</span></div></td></tr>`;
      const query = new URLSearchParams({
        search: searchInput.value.trim(),
        role: roleSelect.value,
        page: String(currentPage),
        limit: '10',
      });
      try {
        const res = await apiRequest(`/admin/users?${query.toString()}`);
        const { users, pagination } = res.data;

        if (!users || users.length === 0) {
          tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><h4>No users found</h4></div></td></tr>`;
        } else {
          tbody.innerHTML = users
            .map(
              (u) => `
              <tr>
                <td><strong>${escapeHtml(u.full_name)}</strong></td>
                <td>${escapeHtml(u.email)}</td>
                <td>${escapeHtml(u.mobile)}</td>
                <td style="text-transform:capitalize;">${escapeHtml(u.role)}</td>
                <td>${u.complaint_count}</td>
                <td><span class="badge ${u.is_active ? 'badge-active' : 'badge-inactive'}">${u.is_active ? 'Active' : 'Deactivated'}</span></td>
                <td>
                  ${
                    u.id === user.id
                      ? '<span style="font-size:0.8rem;color:var(--text-muted);">Current Admin</span>'
                      : `<button type="button" class="btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-primary'} toggle-user-btn" data-id="${u.id}" data-active="${u.is_active ? '1' : '0'}" data-name="${escapeHtml(u.full_name)}">${u.is_active ? 'Deactivate' : 'Activate'}</button>`
                  }
                </td>
              </tr>
            `
            )
            .join('');

          tbody.querySelectorAll('.toggle-user-btn').forEach((btn) => {
            btn.onclick = async () => {
              const currentlyActive = btn.dataset.active === '1';
              const ok = await confirmDialog({
                title: currentlyActive ? 'Deactivate Account' : 'Activate Account',
                message: `Are you sure you want to ${currentlyActive ? 'deactivate' : 'activate'} ${btn.dataset.name}?`,
                confirmText: currentlyActive ? 'Deactivate' : 'Activate',
                danger: currentlyActive,
              });
              if (!ok) return;
              try {
                await apiRequest(`/admin/users/${btn.dataset.id}/status`, {
                  method: 'PATCH',
                  body: { is_active: !currentlyActive },
                });
                showToast('User status updated.', 'success');
                loadUsers();
              } catch (err) {
                showToast(err.message, 'error');
              }
            };
          });
        }

        paginationInfo.textContent = `Page ${pagination.page} of ${pagination.totalPages} (${pagination.total} total)`;
        prevBtn.disabled = pagination.page <= 1;
        nextBtn.disabled = pagination.page >= pagination.totalPages;
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    let timer;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { currentPage = 1; loadUsers(); }, 300);
    });
    roleSelect.addEventListener('change', () => { currentPage = 1; loadUsers(); });
    prevBtn.addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; loadUsers(); } });
    nextBtn.addEventListener('click', () => { currentPage += 1; loadUsers(); });

    loadUsers();
  }

  async function initAdminReports() {
    const user = await requireAuth(['admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'admin-reports', pageTitle: 'Statistical Reports' });

    const summaryEl = document.getElementById('report-summary');
    const officerBody = document.getElementById('report-officers-body');
    const exportBtn = document.getElementById('export-csv-btn');

    try {
      const res = await apiRequest('/admin/reports');
      const report = res.data;

      summaryEl.innerHTML = `
        <div class="stat-card">
          <div><div class="stat-label">Total Complaints</div><div class="stat-value">${report.summary.total_complaints}</div></div>
          <div class="stat-icon stat-icon-navy"><i data-lucide="file-bar-chart"></i></div>
        </div>
        <div class="stat-card">
          <div><div class="stat-label">Reported Financial Loss</div><div class="stat-value" style="font-size:1.35rem;">${formatCurrency(report.summary.total_financial_loss)}</div></div>
          <div class="stat-icon stat-icon-amber"><i data-lucide="indian-rupee"></i></div>
        </div>
        <div class="stat-card">
          <div><div class="stat-label">Resolved Cases</div><div class="stat-value">${report.summary.resolved_complaints}</div></div>
          <div class="stat-icon stat-icon-green"><i data-lucide="check-circle-2"></i></div>
        </div>
      `;

      renderBarChart(document.getElementById('report-chart-category'), report.breakdown_by_category, 'category', 'count', 'No category data.');
      renderBarChart(document.getElementById('report-chart-status'), report.breakdown_by_status, 'status', 'count', 'No status data.');

      officerBody.innerHTML = report.officer_workload.length === 0
        ? `<tr><td colspan="5"><div class="empty-state"><h4>No officers found</h4></div></td></tr>`
        : report.officer_workload
            .map(
              (o) => `
              <tr>
                <td><span class="mono-id">${escapeHtml(o.badge_number)}</span></td>
                <td>${escapeHtml(o.full_name)}</td>
                <td>${escapeHtml(o.department)}</td>
                <td>${o.assigned_count}</td>
                <td>${o.resolved_count}</td>
              </tr>
            `
            )
            .join('');

      exportBtn.onclick = async () => {
        setButtonLoading(exportBtn, true, 'Exporting...');
        try {
          const { blob } = await apiDownloadBlob('/admin/reports?format=csv');
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `cyber-crime-report-${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast('CSV report downloaded.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          setButtonLoading(exportBtn, false);
        }
      };

      refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  window.AdminPortal = {
    initAdminDashboard,
    initAdminComplaints,
    initAdminComplaintDetails,
    initAdminOfficers,
    initAdminUsers,
    initAdminReports,
  };
})();
