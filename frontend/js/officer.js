(function initOfficerModule() {
  const { apiRequest } = window.PortalAPI;
  const { requireAuth, renderAppShell } = window.PortalAuth;
  const {
    escapeHtml,
    showToast,
    confirmDialog,
    statusBadge,
    formatDate,
    setButtonLoading,
    refreshIcons,
  } = window.PortalUI;

  async function initOfficerDashboard() {
    const user = await requireAuth(['officer']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'officer-dashboard', pageTitle: 'Officer Dashboard' });

    const statsEl = document.getElementById('officer-stats');
    const recentEl = document.getElementById('officer-recent-body');

    try {
      const res = await apiRequest('/officer/dashboard');
      const { stats, recentComplaints } = res.data;

      statsEl.innerHTML = `
        <div class="stat-card">
          <div>
            <div class="stat-label">Assigned Cases</div>
            <div class="stat-value">${stats.total}</div>
          </div>
          <div class="stat-icon stat-icon-navy"><i data-lucide="briefcase"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Under Review</div>
            <div class="stat-value">${stats.under_review}</div>
          </div>
          <div class="stat-icon stat-icon-blue"><i data-lucide="file-search"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Active Investigation</div>
            <div class="stat-value">${stats.investigation}</div>
          </div>
          <div class="stat-icon stat-icon-amber"><i data-lucide="radar"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Resolved Cases</div>
            <div class="stat-value">${stats.resolved}</div>
          </div>
          <div class="stat-icon stat-icon-green"><i data-lucide="check-circle-2"></i></div>
        </div>
      `;

      if (!recentComplaints || recentComplaints.length === 0) {
        recentEl.innerHTML = `<tr><td colspan="6"><div class="empty-state"><h4>No cases assigned yet</h4><p>Cases assigned to you by the Administrator will appear here.</p></div></td></tr>`;
      } else {
        recentEl.innerHTML = recentComplaints
          .map(
            (c) => `
            <tr>
              <td><span class="mono-id">${escapeHtml(c.complaint_id)}</span></td>
              <td>${escapeHtml(c.title)}</td>
              <td>${escapeHtml(c.category)}</td>
              <td>${escapeHtml(c.citizen_name)}</td>
              <td>${statusBadge(c.status)}</td>
              <td>
                <a href="./complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-sm btn-primary">Investigate</a>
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

  async function initOfficerComplaints() {
    const user = await requireAuth(['officer']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'officer-complaints', pageTitle: 'Assigned Complaints' });

    const searchInput = document.getElementById('officer-filter-search');
    const statusSelect = document.getElementById('officer-filter-status');
    const sortSelect = document.getElementById('officer-filter-sort');
    const tbody = document.getElementById('officer-complaints-body');
    const paginationInfo = document.getElementById('officer-pagination-info');
    const prevBtn = document.getElementById('officer-prev-btn');
    const nextBtn = document.getElementById('officer-next-btn');

    statusSelect.innerHTML = `<option value="">All Statuses</option>${window.PORTAL_CONFIG.STATUSES.map(
      (s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`
    ).join('')}`;

    let currentPage = 1;

    async function load() {
      tbody.innerHTML = `<tr><td colspan="7"><div class="loading-state"><div class="spinner"></div><span>Loading assigned cases...</span></div></td></tr>`;
      const query = new URLSearchParams({
        search: searchInput.value.trim(),
        status: statusSelect.value,
        sort: sortSelect.value,
        page: String(currentPage),
        limit: '10',
      });

      try {
        const res = await apiRequest(`/officer/complaints?${query.toString()}`);
        const { complaints, pagination } = res.data;

        if (!complaints || complaints.length === 0) {
          tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><h4>No assigned complaints match your search</h4></div></td></tr>`;
        } else {
          tbody.innerHTML = complaints
            .map(
              (c) => `
              <tr>
                <td><span class="mono-id">${escapeHtml(c.complaint_id)}</span></td>
                <td>${escapeHtml(c.title)}</td>
                <td>${escapeHtml(c.category)}</td>
                <td>${escapeHtml(c.citizen_name)}</td>
                <td>${formatDate(c.incident_date)}</td>
                <td>${statusBadge(c.status)}</td>
                <td>
                  <a href="./complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-sm btn-primary">Open Case</a>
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
      timer = setTimeout(() => { currentPage = 1; load(); }, 300);
    });
    statusSelect.addEventListener('change', () => { currentPage = 1; load(); });
    sortSelect.addEventListener('change', () => { currentPage = 1; load(); });
    prevBtn.addEventListener('click', () => { if (currentPage > 1) { currentPage -= 1; load(); } });
    nextBtn.addEventListener('click', () => { currentPage += 1; load(); });

    load();
  }

  async function initOfficerComplaintDetails() {
    const user = await requireAuth(['officer']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'officer-complaints', pageTitle: 'Case Investigation' });

    const params = new URLSearchParams(window.location.search);
    const complaintId = params.get('id');
    const container = document.getElementById('officer-complaint-details-container');

    if (!complaintId) {
      container.innerHTML = `<div class="card"><div class="empty-state"><h4>Missing Complaint ID</h4><a href="./complaints.html" class="btn btn-primary">Back to Assigned Cases</a></div></div>`;
      return;
    }

    async function loadCase() {
      await window.CitizenPortal.renderSharedComplaintDetails({
        user,
        complaintId,
        containerEl: container,
        onLoaded: async (complaint, actionPanel) => {
          const isResolved = complaint.status === 'Resolved' || complaint.status === 'Closed';
          actionPanel.innerHTML = `
            <div class="card">
              <h3 style="margin-top:0;color:var(--navy-900);">Investigation Action</h3>
              <form id="officer-update-form">
                <div class="form-group">
                  <label class="form-label" for="officer-status-select">Investigation Status</label>
                  <select id="officer-status-select" class="form-control" required>
                    ${['Under Review', 'Investigation', 'Resolved', 'Closed']
                      .map(
                        (s) => `<option value="${s}" ${complaint.status === s ? 'selected' : ''}>${s}</option>`
                      )
                      .join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="officer-remarks">Investigation Remarks</label>
                  <textarea id="officer-remarks" class="form-control" rows="3" required placeholder="Document forensic findings, bank freeze actions, or resolution summary..."></textarea>
                </div>
                <div style="display:flex;flex-direction:column;gap:0.6rem;">
                  <button type="submit" id="officer-update-btn" class="btn btn-primary btn-block">Save Investigation Update</button>
                  ${
                    isResolved
                      ? ''
                      : `<button type="button" id="mark-resolved-btn" class="btn btn-cyan btn-block">Mark Investigation as Resolved</button>`
                  }
                </div>
              </form>
            </div>
          `;

          const form = document.getElementById('officer-update-form');
          const saveBtn = document.getElementById('officer-update-btn');
          form.onsubmit = async (e) => {
            e.preventDefault();
            setButtonLoading(saveBtn, true, 'Saving...');
            try {
              await apiRequest(`/officer/complaints/${encodeURIComponent(complaintId)}/status`, {
                method: 'PUT',
                body: {
                  status: document.getElementById('officer-status-select').value,
                  remarks: document.getElementById('officer-remarks').value.trim(),
                },
              });
              showToast('Investigation update recorded.', 'success');
              await loadCase();
            } catch (err) {
              showToast(err.message, 'error');
            } finally {
              setButtonLoading(saveBtn, false);
            }
          };

          const resolveBtn = document.getElementById('mark-resolved-btn');
          if (resolveBtn) {
            resolveBtn.onclick = async () => {
              const remarksText = document.getElementById('officer-remarks').value.trim();
              if (remarksText.length < 3) {
                showToast('Please enter a resolution summary in Investigation Remarks first.', 'warning');
                document.getElementById('officer-remarks').focus();
                return;
              }
              const confirmed = await confirmDialog({
                title: 'Mark Case as Resolved',
                message: `Confirm marking complaint ${complaintId} as Resolved?`,
                confirmText: 'Mark Resolved',
              });
              if (!confirmed) return;
              setButtonLoading(resolveBtn, true, 'Resolving...');
              try {
                await apiRequest(`/officer/complaints/${encodeURIComponent(complaintId)}/status`, {
                  method: 'PUT',
                  body: {
                    status: 'Resolved',
                    remarks: remarksText,
                  },
                });
                showToast('Case marked as Resolved.', 'success');
                await loadCase();
              } catch (err) {
                showToast(err.message, 'error');
              } finally {
                setButtonLoading(resolveBtn, false);
              }
            };
          }
        },
      });
    }

    try {
      await loadCase();
    } catch (err) {
      showToast(err.message, 'error');
      container.innerHTML = `<div class="card"><div class="empty-state"><h4>Access Denied or Case Unavailable</h4><p>${escapeHtml(err.message)}</p><a href="./complaints.html" class="btn btn-primary">Back to Assigned Cases</a></div></div>`;
    }
  }

  window.OfficerPortal = {
    initOfficerDashboard,
    initOfficerComplaints,
    initOfficerComplaintDetails,
  };
})();
