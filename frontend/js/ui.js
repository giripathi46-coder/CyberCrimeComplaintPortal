(function initUI() {
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function ensureToastContainer() {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message, type = 'info', duration = 4200) {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const iconName =
      type === 'success'
        ? 'check-circle-2'
        : type === 'error'
          ? 'alert-octagon'
          : type === 'warning'
            ? 'alert-triangle'
            : 'info';

    toast.innerHTML = `
      <i data-lucide="${iconName}" style="width:18px;height:18px;flex-shrink:0;margin-top:2px;"></i>
      <div style="flex:1;">${escapeHtml(message)}</div>
    `;

    container.appendChild(toast);
    refreshIcons();

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  function confirmDialog({
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    danger = false,
  }) {
    return new Promise((resolve) => {
      let backdrop = document.getElementById('portal-confirm-modal');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'portal-confirm-modal';
        backdrop.className = 'modal-backdrop';
        backdrop.innerHTML = `
          <div class="modal-dialog" role="dialog" aria-modal="true">
            <div class="modal-header">
              <h3 id="confirm-modal-title"></h3>
              <button type="button" class="btn btn-sm btn-secondary" id="confirm-modal-close">&times;</button>
            </div>
            <div class="modal-body" id="confirm-modal-body"></div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="confirm-modal-cancel"></button>
              <button type="button" class="btn" id="confirm-modal-ok"></button>
            </div>
          </div>
        `;
        document.body.appendChild(backdrop);
      }

      document.getElementById('confirm-modal-title').textContent = title;
      document.getElementById('confirm-modal-body').textContent = message;
      const cancelBtn = document.getElementById('confirm-modal-cancel');
      const okBtn = document.getElementById('confirm-modal-ok');
      const closeBtn = document.getElementById('confirm-modal-close');

      cancelBtn.textContent = cancelText;
      okBtn.textContent = confirmText;
      okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;

      backdrop.classList.add('open');

      const cleanup = (result) => {
        backdrop.classList.remove('open');
        okBtn.onclick = null;
        cancelBtn.onclick = null;
        closeBtn.onclick = null;
        resolve(result);
      };

      okBtn.onclick = () => cleanup(true);
      cancelBtn.onclick = () => cleanup(false);
      closeBtn.onclick = () => cleanup(false);
    });
  }

  function showPreviewModal({ title, url, mimeType }) {
    let backdrop = document.getElementById('portal-preview-modal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'portal-preview-modal';
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal-dialog" style="max-width:780px;" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3 id="preview-modal-title">Evidence Preview</h3>
            <button type="button" class="btn btn-sm btn-secondary" id="preview-modal-close">Close</button>
          </div>
          <div class="modal-body" id="preview-modal-body" style="max-height:75vh;overflow:auto;text-align:center;"></div>
        </div>
      `;
      document.body.appendChild(backdrop);
    }

    document.getElementById('preview-modal-title').textContent = title || 'Evidence Preview';
    const body = document.getElementById('preview-modal-body');

    if (mimeType && mimeType.startsWith('image/')) {
      body.innerHTML = `<img src="${url}" alt="${escapeHtml(title)}" style="max-width:100%;max-height:68vh;margin:0 auto;border-radius:8px;">`;
    } else if (mimeType === 'application/pdf') {
      body.innerHTML = `<iframe src="${url}" style="width:100%;height:68vh;border:none;border-radius:6px;"></iframe>`;
    } else {
      body.innerHTML = `<p>Preview is not supported for this file format. Please use Download instead.</p>`;
    }

    backdrop.classList.add('open');
    document.getElementById('preview-modal-close').onclick = () => {
      backdrop.classList.remove('open');
      body.innerHTML = '';
      URL.revokeObjectURL(url);
    };
  }

  function statusBadge(status) {
    const slug = String(status || 'Submitted')
      .toLowerCase()
      .replace(/\s+/g, '-');
    return `<span class="badge badge-${escapeHtml(slug)}">${escapeHtml(status)}</span>`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const raw = String(dateStr).slice(0, 10);
    const parts = raw.split('-');
    if (parts.length === 3) {
      const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
      return date.toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        timeZone: 'UTC',
      });
    }
    return new Date(dateStr).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return '—';
    return new Date(isoStr).toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatCurrency(amount) {
    if (amount === null || amount === undefined || amount === '') return 'Not Reported';
    const num = Number(amount);
    if (!Number.isFinite(num)) return 'Not Reported';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(num);
  }

  function formatFileSize(bytes) {
    const num = Number(bytes || 0);
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  }

  function setButtonLoading(button, isLoading, loadingText = 'Processing...') {
    if (!button) return;
    if (isLoading) {
      button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner spinner-sm"></span> ${escapeHtml(loadingText)}`;
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
      }
      refreshIcons();
    }
  }

  function showFormError(el, message) {
    if (!el) return;
    if (!message) {
      el.textContent = '';
      el.classList.remove('visible');
      return;
    }
    el.textContent = message;
    el.classList.add('visible');
  }

  window.PortalUI = {
    escapeHtml,
    refreshIcons,
    showToast,
    confirmDialog,
    showPreviewModal,
    statusBadge,
    formatDate,
    formatDateTime,
    formatCurrency,
    formatFileSize,
    setButtonLoading,
    showFormError,
  };
})();
