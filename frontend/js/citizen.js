(function initCitizenModule() {
  const { apiRequest, apiDownloadBlob } = window.PortalAPI;
  const { requireAuth, renderAppShell } = window.PortalAuth;
  const {
    escapeHtml,
    showToast,
    showPreviewModal,
    statusBadge,
    formatDate,
    formatDateTime,
    formatCurrency,
    formatFileSize,
    setButtonLoading,
    showFormError,
    refreshIcons,
  } = window.PortalUI;

  async function initCitizenDashboard() {
    const user = await requireAuth(['citizen']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'citizen-dashboard', pageTitle: 'Citizen Dashboard' });

    const statsEl = document.getElementById('citizen-stats');
    const recentEl = document.getElementById('recent-complaints-body');

    try {
      const res = await apiRequest('/complaints/dashboard');
      const { stats, recentComplaints } = res.data;

      statsEl.innerHTML = `
        <div class="stat-card">
          <div>
            <div class="stat-label">Total Complaints</div>
            <div class="stat-value">${stats.total}</div>
          </div>
          <div class="stat-icon stat-icon-navy"><i data-lucide="file-text"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Pending Complaints</div>
            <div class="stat-value">${stats.pending}</div>
          </div>
          <div class="stat-icon stat-icon-amber"><i data-lucide="clock"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Under Review / Investigation</div>
            <div class="stat-value">${stats.under_review}</div>
          </div>
          <div class="stat-icon stat-icon-blue"><i data-lucide="search-check"></i></div>
        </div>
        <div class="stat-card">
          <div>
            <div class="stat-label">Resolved Complaints</div>
            <div class="stat-value">${stats.resolved}</div>
          </div>
          <div class="stat-icon stat-icon-green"><i data-lucide="check-circle-2"></i></div>
        </div>
      `;

      if (!recentComplaints || recentComplaints.length === 0) {
        recentEl.innerHTML = `
          <tr>
            <td colspan="6">
              <div class="empty-state">
                <div class="empty-state-icon"><i data-lucide="shield-plus"></i></div>
                <h4>No complaints filed yet</h4>
                <p>Report a cybercrime incident to generate a tracking ID and begin investigation.</p>
                <a href="./submit-complaint.html" class="btn btn-primary btn-sm">Submit New Complaint</a>
              </div>
            </td>
          </tr>
        `;
      } else {
        recentEl.innerHTML = recentComplaints
          .map(
            (c) => `
            <tr>
              <td><span class="mono-id">${escapeHtml(c.complaint_id)}</span></td>
              <td>${escapeHtml(c.title)}</td>
              <td>${escapeHtml(c.category)}</td>
              <td>${formatDate(c.created_at)}</td>
              <td>${statusBadge(c.status)}</td>
              <td>
                <a href="./complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-sm btn-secondary">
                  View Details
                </a>
              </td>
            </tr>
          `
          )
          .join('');
      }
      refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
      recentEl.innerHTML = `<tr><td colspan="6" style="color:var(--danger-600);padding:1.25rem;">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function initSubmitComplaint() {
    const user = await requireAuth(['citizen']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'submit-complaint', pageTitle: 'Report Cybercrime' });

    const categorySelect = document.getElementById('category');
    categorySelect.innerHTML = `<option value="">Select cybercrime category</option>${window.PORTAL_CONFIG.CATEGORIES.map(
      (cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`
    ).join('')}`;

    const incidentDateInput = document.getElementById('incident_date');
    incidentDateInput.max = new Date().toISOString().slice(0, 10);

    const evidenceInput = document.getElementById('evidence');
    const selectedFilesList = document.getElementById('selected-files-list');
    let stagedFiles = [];

    function renderStagedFiles() {
      if (stagedFiles.length === 0) {
        selectedFilesList.innerHTML = '';
        return;
      }
      selectedFilesList.innerHTML = stagedFiles
        .map(
          (file, idx) => `
          <div class="evidence-item">
            <div class="evidence-meta">
              <div class="evidence-name">${escapeHtml(file.name)}</div>
              <div class="evidence-sub">${formatFileSize(file.size)} &bull; ${escapeHtml(file.type || 'document')}</div>
            </div>
            <button type="button" class="btn btn-sm btn-secondary remove-staged-btn" data-idx="${idx}">Remove</button>
          </div>
        `
        )
        .join('');

      selectedFilesList.querySelectorAll('.remove-staged-btn').forEach((btn) => {
        btn.onclick = () => {
          stagedFiles.splice(Number(btn.dataset.idx), 1);
          renderStagedFiles();
        };
      });
    }

    evidenceInput.addEventListener('change', () => {
      const incoming = Array.from(evidenceInput.files || []);
      for (const file of incoming) {
        if (stagedFiles.length >= 5) {
          showToast('Maximum 5 evidence files can be attached per submission.', 'warning');
          break;
        }
        if (file.size > 5 * 1024 * 1024) {
          showToast(`${file.name} exceeds the 5 MB limit.`, 'error');
          continue;
        }
        stagedFiles.push(file);
      }
      evidenceInput.value = '';
      renderStagedFiles();
    });

    const form = document.getElementById('submit-complaint-form');
    const errorEl = document.getElementById('submit-complaint-error');
    const submitBtn = document.getElementById('submit-complaint-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(errorEl, '');

      const formData = new FormData();
      formData.append('title', form.title.value.trim());
      formData.append('category', form.category.value);
      formData.append('description', form.description.value.trim());
      formData.append('incident_date', form.incident_date.value);
      formData.append('location', form.location.value.trim());
      formData.append('financial_loss', form.financial_loss.value.trim());
      formData.append('transaction_id', form.transaction_id.value.trim());
      formData.append('suspect_name', form.suspect_name.value.trim());
      formData.append('suspect_contact', form.suspect_contact.value.trim());

      for (const file of stagedFiles) {
        formData.append('evidence', file);
      }

      setButtonLoading(submitBtn, true, 'Submitting Complaint...');
      try {
        const res = await apiRequest('/complaints', {
          method: 'POST',
          body: formData,
        });
        const createdId = res.data.complaint.complaint_id;
        showToast(`Complaint ${createdId} submitted successfully!`, 'success');
        setTimeout(() => {
          window.location.href = `./complaint-details.html?id=${encodeURIComponent(createdId)}`;
        }, 650);
      } catch (err) {
        showFormError(errorEl, err.message);
        showToast(err.message, 'error');
      } finally {
        setButtonLoading(submitBtn, false);
      }
    });
  }

  async function initMyComplaints() {
    const user = await requireAuth(['citizen']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'my-complaints', pageTitle: 'My Complaints' });

    const searchInput = document.getElementById('filter-search');
    const statusSelect = document.getElementById('filter-status');
    const sortSelect = document.getElementById('filter-sort');
    const tbody = document.getElementById('complaints-table-body');
    const paginationInfo = document.getElementById('pagination-info');
    const prevBtn = document.getElementById('prev-page-btn');
    const nextBtn = document.getElementById('next-page-btn');

    statusSelect.innerHTML = `<option value="">All Statuses</option>${window.PORTAL_CONFIG.STATUSES.map(
      (s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`
    ).join('')}`;

    let currentPage = 1;

    async function loadComplaints() {
      tbody.innerHTML = `<tr><td colspan="6"><div class="loading-state"><div class="spinner"></div><span>Loading complaints...</span></div></td></tr>`;
      const query = new URLSearchParams({
        search: searchInput.value.trim(),
        status: statusSelect.value,
        sort: sortSelect.value,
        page: String(currentPage),
        limit: '10',
      });

      try {
        const res = await apiRequest(`/complaints?${query.toString()}`);
        const { complaints, pagination } = res.data;

        if (!complaints || complaints.length === 0) {
          tbody.innerHTML = `
            <tr>
              <td colspan="6">
                <div class="empty-state">
                  <div class="empty-state-icon"><i data-lucide="search-x"></i></div>
                  <h4>No matching complaints found</h4>
                  <p>Try clearing your filters or submit a new cybercrime complaint.</p>
                </div>
              </td>
            </tr>
          `;
        } else {
          tbody.innerHTML = complaints
            .map(
              (c) => `
              <tr>
                <td><span class="mono-id">${escapeHtml(c.complaint_id)}</span></td>
                <td>${escapeHtml(c.title)}</td>
                <td>${escapeHtml(c.category)}</td>
                <td>${formatDate(c.created_at)}</td>
                <td>${statusBadge(c.status)}</td>
                <td>
                  <a href="./complaint-details.html?id=${encodeURIComponent(c.complaint_id)}" class="btn btn-sm btn-primary">
                    View Details
                  </a>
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
        tbody.innerHTML = `<tr><td colspan="6" style="color:var(--danger-600);padding:1.25rem;">${escapeHtml(err.message)}</td></tr>`;
      }
    }

    let debounceTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        currentPage = 1;
        loadComplaints();
      }, 300);
    });

    statusSelect.addEventListener('change', () => {
      currentPage = 1;
      loadComplaints();
    });

    sortSelect.addEventListener('change', () => {
      currentPage = 1;
      loadComplaints();
    });

    prevBtn.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage -= 1;
        loadComplaints();
      }
    });

    nextBtn.addEventListener('click', () => {
      currentPage += 1;
      loadComplaints();
    });

    loadComplaints();
  }

  async function renderSharedComplaintDetails({
    user,
    complaintId,
    containerEl,
    onLoaded,
  }) {
    const res = await apiRequest(`/complaints/${encodeURIComponent(complaintId)}`);
    const { complaint, updates, evidence } = res.data;

    const evidenceHtml =
      evidence.length === 0
        ? `<div class="empty-state" style="padding:1.4rem;"><p style="margin:0;">No supporting evidence uploaded yet.</p></div>`
        : `<div class="evidence-list">
            ${evidence
              .map(
                (ev) => `
              <div class="evidence-item">
                <div class="evidence-meta">
                  <div class="evidence-name">${escapeHtml(ev.original_name)}</div>
                  <div class="evidence-sub">${formatFileSize(ev.file_size)} &bull; Uploaded ${formatDateTime(ev.created_at)} by ${escapeHtml(ev.uploaded_by_name)}</div>
                </div>
                <div style="display:flex;gap:0.4rem;">
                  ${
                    ev.mime_type.startsWith('image/') || ev.mime_type === 'application/pdf'
                      ? `<button type="button" class="btn btn-sm btn-secondary preview-evidence-btn" data-id="${ev.id}" data-name="${escapeHtml(ev.original_name)}" data-mime="${escapeHtml(ev.mime_type)}">Preview</button>`
                      : ''
                  }
                  <button type="button" class="btn btn-sm btn-primary download-evidence-btn" data-id="${ev.id}" data-name="${escapeHtml(ev.original_name)}">Download</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>`;

    const timelineHtml =
      updates.length === 0
        ? `<p style="color:var(--text-muted);">No updates recorded yet.</p>`
        : `<div class="timeline">
            ${updates
              .map(
                (u) => `
              <div class="timeline-item">
                <div class="timeline-dot"></div>
                <div class="timeline-header">
                  ${statusBadge(u.status)}
                  <span class="timeline-time">${formatDateTime(u.created_at)}</span>
                </div>
                <p class="timeline-remarks">${escapeHtml(u.remarks)}</p>
                <div class="timeline-author">Updated by ${escapeHtml(u.updated_by_name)} (${escapeHtml(u.updated_by_role)})</div>
              </div>
            `
              )
              .join('')}
          </div>`;

    containerEl.innerHTML = `
      <div class="page-header-bar">
        <div>
          <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
            <span class="mono-id" style="font-size:1.15rem;">${escapeHtml(complaint.complaint_id)}</span>
            ${statusBadge(complaint.status)}
          </div>
          <h2 style="margin:0.35rem 0 0;color:var(--navy-900);">${escapeHtml(complaint.title)}</h2>
        </div>
      </div>

      <div class="details-grid">
        <div style="display:flex;flex-direction:column;gap:1.25rem;">
          <div class="card">
            <h3 style="margin-top:0;color:var(--navy-900);">Incident & Complaint Details</h3>
            <div class="info-grid">
              <div>
                <div class="info-item-label">Category</div>
                <div class="info-item-value">${escapeHtml(complaint.category)}</div>
              </div>
              <div>
                <div class="info-item-label">Incident Date</div>
                <div class="info-item-value">${formatDate(complaint.incident_date)}</div>
              </div>
              <div>
                <div class="info-item-label">Incident Location</div>
                <div class="info-item-value">${escapeHtml(complaint.location || 'Not Provided')}</div>
              </div>
              <div>
                <div class="info-item-label">Financial Loss</div>
                <div class="info-item-value">${formatCurrency(complaint.financial_loss)}</div>
              </div>
              <div>
                <div class="info-item-label">Transaction ID / Reference</div>
                <div class="info-item-value">${escapeHtml(complaint.transaction_id || 'Not Provided')}</div>
              </div>
              <div>
                <div class="info-item-label">Submitted On</div>
                <div class="info-item-value">${formatDateTime(complaint.created_at)}</div>
              </div>
              <div>
                <div class="info-item-label">Suspect Name</div>
                <div class="info-item-value">${escapeHtml(complaint.suspect_name || 'Not Provided')}</div>
              </div>
              <div>
                <div class="info-item-label">Suspect Contact Information</div>
                <div class="info-item-value">${escapeHtml(complaint.suspect_contact || 'Not Provided')}</div>
              </div>
            </div>
            <div style="margin-top:1.15rem;padding-top:1rem;border-top:1px solid var(--border-color);">
              <div class="info-item-label">Detailed Description</div>
              <p style="margin:0.35rem 0 0;white-space:pre-line;color:var(--text-primary);">${escapeHtml(complaint.description)}</p>
            </div>
          </div>

          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;margin-bottom:1rem;">
              <h3 style="margin:0;color:var(--navy-900);">Supporting Digital Evidence</h3>
            </div>
            ${evidenceHtml}
            <form id="upload-more-evidence-form" style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border-color);">
              <label class="form-label" for="additional-evidence">Upload Additional Evidence (JPG, PNG, PDF, DOC/DOCX, TXT, CSV &bull; Max 5 MB each)</label>
              <div style="display:flex;gap:0.65rem;flex-wrap:wrap;align-items:center;">
                <input type="file" id="additional-evidence" name="evidence" class="form-control" style="flex:1;min-width:220px;" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.txt,.csv,.doc,.docx">
                <button type="submit" id="upload-evidence-btn" class="btn btn-primary">Upload Files</button>
              </div>
            </form>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:1.25rem;">
          <div class="card">
            <h3 style="margin-top:0;color:var(--navy-900);">Assignment & Complainant</h3>
            <div class="info-grid" style="grid-template-columns:1fr;">
              <div>
                <div class="info-item-label">Reported By</div>
                <div class="info-item-value">${escapeHtml(complaint.citizen_name)} (${escapeHtml(complaint.citizen_email)})</div>
              </div>
              <div>
                <div class="info-item-label">Assigned Cyber Crime Officer</div>
                <div class="info-item-value">
                  ${
                    complaint.officer_name
                      ? `${escapeHtml(complaint.officer_name)} (${escapeHtml(complaint.officer_badge)}) &bull; ${escapeHtml(complaint.officer_department)}`
                      : 'Pending officer assignment'
                  }
                </div>
              </div>
            </div>
          </div>

          <div id="role-action-panel"></div>

          <div class="card">
            <h3 style="margin-top:0;color:var(--navy-900);">Investigation Timeline</h3>
            ${timelineHtml}
          </div>
        </div>
      </div>
    `;

    containerEl.querySelectorAll('.preview-evidence-btn').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const { blob, mimeType } = await apiDownloadBlob(
            `/complaints/${encodeURIComponent(complaintId)}/evidence/${btn.dataset.id}/download?preview=1`
          );
          const url = URL.createObjectURL(blob);
          showPreviewModal({
            title: btn.dataset.name,
            url,
            mimeType: btn.dataset.mime || mimeType,
          });
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
    });

    containerEl.querySelectorAll('.download-evidence-btn').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const { blob } = await apiDownloadBlob(
            `/complaints/${encodeURIComponent(complaintId)}/evidence/${btn.dataset.id}/download`
          );
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = btn.dataset.name || 'evidence';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
    });

    const uploadForm = document.getElementById('upload-more-evidence-form');
    const uploadBtn = document.getElementById('upload-evidence-btn');
    const fileInput = document.getElementById('additional-evidence');
    uploadForm.onsubmit = async (e) => {
      e.preventDefault();
      if (!fileInput.files || fileInput.files.length === 0) {
        showToast('Please select at least one file to upload.', 'warning');
        return;
      }
      const fd = new FormData();
      for (const file of fileInput.files) {
        fd.append('evidence', file);
      }
      setButtonLoading(uploadBtn, true, 'Uploading...');
      try {
        await apiRequest(`/complaints/${encodeURIComponent(complaintId)}/evidence`, {
          method: 'POST',
          body: fd,
        });
        showToast('Evidence uploaded successfully.', 'success');
        await renderSharedComplaintDetails({ user, complaintId, containerEl, onLoaded });
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setButtonLoading(uploadBtn, false);
      }
    };

    if (typeof onLoaded === 'function') {
      await onLoaded(complaint, document.getElementById('role-action-panel'));
    }

    refreshIcons();
  }

  async function initCitizenComplaintDetails() {
    const user = await requireAuth(['citizen']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'my-complaints', pageTitle: 'Complaint Details' });

    const params = new URLSearchParams(window.location.search);
    const complaintId = params.get('id');
    const container = document.getElementById('complaint-details-container');

    if (!complaintId) {
      container.innerHTML = `<div class="card"><div class="empty-state"><h4>No Complaint ID Specified</h4><a href="./my-complaints.html" class="btn btn-primary">Back to My Complaints</a></div></div>`;
      return;
    }

    try {
      await renderSharedComplaintDetails({ user, complaintId, containerEl: container });
    } catch (err) {
      showToast(err.message, 'error');
      container.innerHTML = `<div class="card"><div class="empty-state"><h4>Unable to Load Complaint</h4><p>${escapeHtml(err.message)}</p><a href="./my-complaints.html" class="btn btn-primary">Back to My Complaints</a></div></div>`;
    }
  }

  async function initProfilePage() {
    const user = await requireAuth(['citizen', 'officer', 'admin']);
    if (!user) return;
    renderAppShell(user, { activeNav: 'profile', pageTitle: 'Profile & Security' });

    const profileForm = document.getElementById('profile-form');
    const passwordForm = document.getElementById('password-form');
    const profileBtn = document.getElementById('save-profile-btn');
    const passwordBtn = document.getElementById('change-password-btn');
    const profileError = document.getElementById('profile-error');
    const passwordError = document.getElementById('password-error');

    profileForm.full_name.value = user.full_name || '';
    profileForm.email.value = user.email || '';
    profileForm.mobile.value = user.mobile || '';
    profileForm.address.value = user.address || '';
    document.getElementById('profile-role-display').textContent = user.role.toUpperCase();

    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(profileError, '');
      setButtonLoading(profileBtn, true, 'Saving...');
      try {
        const res = await apiRequest('/auth/profile', {
          method: 'PUT',
          body: {
            full_name: profileForm.full_name.value.trim(),
            mobile: profileForm.mobile.value.trim(),
            address: profileForm.address.value.trim(),
          },
        });
        localStorage.setItem(window.PortalAPI.USER_KEY, JSON.stringify(res.data.user));
        renderAppShell(res.data.user, { activeNav: 'profile', pageTitle: 'Profile & Security' });
        showToast('Profile updated successfully.', 'success');
      } catch (err) {
        showFormError(profileError, err.message);
      } finally {
        setButtonLoading(profileBtn, false);
      }
    });

    passwordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(passwordError, '');

      const current_password = passwordForm.current_password.value;
      const new_password = passwordForm.new_password.value;
      const confirm_password = passwordForm.confirm_password.value;

      if (new_password !== confirm_password) {
        showFormError(passwordError, 'New password and confirmation do not match.');
        return;
      }

      setButtonLoading(passwordBtn, true, 'Updating...');
      try {
        await apiRequest('/auth/change-password', {
          method: 'PUT',
          body: { current_password, new_password, confirm_password },
        });
        passwordForm.reset();
        showToast('Password updated successfully.', 'success');
      } catch (err) {
        showFormError(passwordError, err.message);
      } finally {
        setButtonLoading(passwordBtn, false);
      }
    });
  }

  window.CitizenPortal = {
    initCitizenDashboard,
    initSubmitComplaint,
    initMyComplaints,
    initCitizenComplaintDetails,
    initProfilePage,
    renderSharedComplaintDetails,
  };
})();
