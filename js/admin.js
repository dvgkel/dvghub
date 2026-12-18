/* ==========================================================================
   Kelantan Dhamma Volunteer Group — Admin Dashboard & Activity CRUD (Stage 2)
   ========================================================================== */

import {
  apiGet,
  apiPost,
  clearSessionToken,
  getConfiguredApiUrl,
  getSessionToken,
  isLiveBackendConfigured,
  sanitizeSafeUrl,
  saveConfiguredApiUrl,
  setSessionToken,
} from './api.js';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_STATUSES,
  POSTER_PRESETS,
  formatActivityDateRange,
  formatReadableDate,
  formatTimeRange,
  generateNextActivityId,
  getActivities,
  getFormConfigs,
  getRegistrations,
  getStatusClass,
  saveActivities,
  saveFormConfigs,
  saveRegistrations,
  showToast,
  validateActivityPayload,
} from './app.js';
import { initFormBuilder } from './form-builder.js';
import { openShareFormModal } from './share.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initAdminPortal() {
  const authScreen = document.getElementById('auth-screen');
  const adminShell = document.getElementById('admin-shell');
  if (!authScreen || !adminShell) return;

  const loginForm = document.getElementById('admin-login-form');
  const emailInput = document.getElementById('login-email');
  const passInput = document.getElementById('login-password');
  const authError = document.getElementById('auth-error');
  const authDemoBox = document.getElementById('auth-demo-box');
  const authConnLabel = document.getElementById('auth-conn-label');
  const authSigninBlock = document.getElementById('auth-signin-block');
  const setupBlock = document.getElementById('first-admin-setup-block');
  const setupForm = document.getElementById('first-admin-setup-form');
  const setupError = document.getElementById('setup-error');

  const adminNameEl = document.getElementById('current-admin-name');
  const adminRoleEl = document.getElementById('current-admin-role');
  const sidebar = document.getElementById('admin-sidebar');
  const sidebarToggle = document.getElementById('sidebar-toggle-btn');
  const topbarViewName = document.getElementById('topbar-view-name');
  const navUsersBtn = document.getElementById('nav-users-btn');
  const topbarSyncBtn = document.getElementById('topbar-sync-btn');

  const modal = document.getElementById('admin-modal');
  const modalDialog = modal?.querySelector('.modal-dialog');
  const modalTitle = document.getElementById('admin-modal-title');
  const modalBody = document.getElementById('admin-modal-body');
  const modalFooter = document.getElementById('admin-modal-footer');
  const modalCloseBtn = document.getElementById('admin-modal-close');

  let currentUser = null;
  let formBuilderApi = null;
  let activities = getActivities();
  let registrations = getRegistrations();
  let liveFormConfigs = {};
  let usersList = [];

  function openModal(title, bodyHtml, footerHtml = '', isWide = false) {
    if (!modal) return;
    modalDialog?.classList.toggle('modal-dialog--wide', isWide);
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalFooter.innerHTML =
      footerHtml || '<button type="button" class="btn btn-secondary btn-sm" id="modal-default-close">Close</button>';
    modal.classList.add('is-open');
    document.getElementById('modal-default-close')?.addEventListener('click', closeModal);
  }

  function closeModal() {
    modal?.classList.remove('is-open');
    modalDialog?.classList.remove('modal-dialog--wide');
  }

  modalCloseBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  function refreshAllViews() {
    if (!isLiveBackendConfigured()) {
      const saved = saveActivities(activities);
      if (!saved) {
        showToast('Browser storage is full. Try using a smaller poster image or clearing old drafts.');
      }
    }
    renderDashboardOverview();
    renderAdminActivities();
    syncParticipantActivityDropdown();
    renderParticipants();
    renderUsersView();
    formBuilderApi?.refreshActivities();
  }

  function mountWorkspaceForUser(user) {
    currentUser = user;
    authScreen.style.display = 'none';
    adminShell.style.display = 'grid';
    if (adminNameEl) adminNameEl.textContent = user.name;
    if (adminRoleEl) adminRoleEl.textContent = user.role;

    const isSuperAdmin = user.role === 'Super Admin';
    if (navUsersBtn) navUsersBtn.style.display = isSuperAdmin ? 'flex' : 'none';
    if (topbarSyncBtn) topbarSyncBtn.style.display = isLiveBackendConfigured() ? 'inline-flex' : 'none';

    syncParticipantActivityDropdown();
    renderDashboardOverview();
    renderAdminActivities();
    renderParticipants();
    renderUsersView();

    const fbOptions = isLiveBackendConfigured()
      ? {
          getConfigsFn: () => liveFormConfigs,
          saveConfigFn: async (activityId, fields) => {
            const res = await apiPost('saveFormConfig', { activity_id: activityId, fields });
            liveFormConfigs[activityId] = res.fields || fields;
          },
        }
      : {};

    formBuilderApi = initFormBuilder(openModal, closeModal, getScopedActivities, fbOptions);
  }

  function signInLocalPreview(user) {
    activities = getActivities();
    registrations = getRegistrations();
    usersList = [
      {
        user_id: 'USR-001',
        name: 'Wei Jie Tan',
        email: 'admin@dhammavolunteer.org',
        role: 'Super Admin',
        assigned_activities: [],
        account_status: 'Active',
      },
      {
        user_id: 'USR-002',
        name: 'Mei Ling Tan',
        email: 'meiling@dhammavolunteer.org',
        role: 'Activity PIC',
        assigned_activities: ['ACT-001', 'ACT-005'],
        account_status: 'Active',
      },
    ];
    mountWorkspaceForUser(user);
    showToast(`Signed in as ${user.name} (${user.role} — Local Preview)`);
  }

  async function bootstrapLiveDashboard(user) {
    const res = await apiPost('getAdminBootstrap', {});
    activities = Array.isArray(res.activities) ? res.activities : [];
    registrations = Array.isArray(res.registrations) ? res.registrations : [];
    liveFormConfigs = res.formConfigs && typeof res.formConfigs === 'object' ? res.formConfigs : {};
    usersList = Array.isArray(res.users) ? res.users : [];
    mountWorkspaceForUser(res.user || user);
  }

  async function refreshAuthConnectionUI() {
    const live = isLiveBackendConfigured();
    if (authConnLabel) {
      authConnLabel.textContent = live ? 'Google Sheets Connected' : 'Local Preview Mode';
      authConnLabel.classList.toggle('is-live', live);
    }
    if (authDemoBox) {
      authDemoBox.style.display = live ? 'none' : 'block';
    }
    if (!live) {
      if (authSigninBlock) authSigninBlock.style.display = 'block';
      if (setupBlock) setupBlock.style.display = 'none';
      return;
    }

    try {
      const health = await apiGet('health');
      const needsFirstAdmin = health.hasUsers === false;
      if (authSigninBlock) authSigninBlock.style.display = needsFirstAdmin ? 'none' : 'block';
      if (setupBlock) setupBlock.style.display = needsFirstAdmin ? 'block' : 'none';
    } catch (err) {
      if (authSigninBlock) authSigninBlock.style.display = 'block';
      if (setupBlock) setupBlock.style.display = 'none';
      if (authError) {
        authError.textContent = `Google Sheets connection error: ${err.message}`;
        authError.classList.add('is-visible');
      }
    }
  }

  function openSheetsSetupModal() {
    const currentUrl = getConfiguredApiUrl();
    openModal(
      'Google Sheets Backend Connection',
      `
        <div style="display: flex; flex-direction: column; gap: 14px; font-size: 14px;">
          <p style="margin: 0; color: var(--muted);">
            Paste the deployed <strong>Google Apps Script Web App URL</strong> (<span class="td-mono">https://script.google.com/macros/s/.../exec</span>) to connect this dashboard and public hub directly to your Google Sheet.
          </p>
          <div class="form-group">
            <label class="form-label" for="sheets-api-url-input">Apps Script Web App URL</label>
            <input
              type="url"
              id="sheets-api-url-input"
              class="input-field td-mono"
              value="${escapeHtml(currentUrl)}"
              placeholder="https://script.google.com/macros/s/.../exec"
            />
            <span id="sheets-setup-status" style="font-size: 12.5px; color: var(--muted);">
              ${currentUrl ? 'Currently connected to Google Sheets.' : 'Leave blank to use offline Local Preview Mode.'}
            </span>
          </div>
        </div>
      `,
      `
        ${currentUrl ? '<button type="button" class="btn btn-secondary btn-sm" id="sheets-disconnect-btn">Use Local Preview</button>' : ''}
        <button type="button" class="btn btn-secondary btn-sm" id="sheets-cancel-btn">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="sheets-save-test-btn">Test &amp; Save</button>
      `,
    );

    const urlInput = document.getElementById('sheets-api-url-input');
    const statusEl = document.getElementById('sheets-setup-status');

    document.getElementById('sheets-cancel-btn')?.addEventListener('click', closeModal);

    document.getElementById('sheets-disconnect-btn')?.addEventListener('click', () => {
      saveConfiguredApiUrl('');
      clearSessionToken();
      closeModal();
      refreshAuthConnectionUI();
      showToast('Switched to Local Preview Mode.');
      if (currentUser) {
        currentUser = null;
        adminShell.style.display = 'none';
        authScreen.style.display = 'grid';
      }
    });

    document.getElementById('sheets-save-test-btn')?.addEventListener('click', async () => {
      const raw = urlInput?.value.trim() || '';
      if (!raw) {
        saveConfiguredApiUrl('');
        closeModal();
        refreshAuthConnectionUI();
        showToast('Switched to Local Preview Mode.');
        return;
      }

      const saveBtn = document.getElementById('sheets-save-test-btn');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Testing...';
      }
      if (statusEl) {
        statusEl.style.color = 'var(--muted)';
        statusEl.textContent = 'Checking connection to Google Apps Script...';
      }

      const check = saveConfiguredApiUrl(raw);
      if (!check.valid) {
        if (statusEl) {
          statusEl.style.color = 'var(--status-closed)';
          statusEl.textContent = check.error;
        }
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Test & Save';
        }
        return;
      }

      try {
        await apiGet('health', {}, check.normalized);
        saveConfiguredApiUrl(check.normalized);
        closeModal();
        await refreshAuthConnectionUI();
        showToast('Connected to Google Sheets successfully.');
        if (currentUser) {
          clearSessionToken();
          currentUser = null;
          adminShell.style.display = 'none';
          authScreen.style.display = 'grid';
          showToast('Please sign in with your Google Sheets coordinator account.');
        }
      } catch (err) {
        saveConfiguredApiUrl(currentUrl);
        if (statusEl) {
          statusEl.style.color = 'var(--status-closed)';
          statusEl.textContent = err.message || 'Could not reach the Google Apps Script Web App.';
        }
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Test & Save';
        }
      }
    });
  }

  document.getElementById('open-sheets-setup-btn')?.addEventListener('click', openSheetsSetupModal);
  document.getElementById('topbar-sheets-btn')?.addEventListener('click', openSheetsSetupModal);

  topbarSyncBtn?.addEventListener('click', async () => {
    if (!isLiveBackendConfigured() || !getSessionToken()) return;
    const orig = topbarSyncBtn.textContent;
    topbarSyncBtn.disabled = true;
    topbarSyncBtn.textContent = 'Syncing...';
    try {
      await bootstrapLiveDashboard(currentUser);
      showToast('Refreshed latest data from Google Sheets.');
    } catch (err) {
      showToast(err.message || 'Refresh failed.');
    } finally {
      topbarSyncBtn.disabled = false;
      topbarSyncBtn.textContent = orig;
    }
  });

  document.getElementById('demo-super-admin')?.addEventListener('click', () => {
    if (emailInput) emailInput.value = 'admin@dhammavolunteer.org';
    if (passInput) passInput.value = 'demo-preview';
    signInLocalPreview({
      name: 'Wei Jie Tan',
      email: 'admin@dhammavolunteer.org',
      role: 'Super Admin',
      assignedActivities: null,
    });
  });

  document.getElementById('demo-pic-admin')?.addEventListener('click', () => {
    if (emailInput) emailInput.value = 'meiling@dhammavolunteer.org';
    if (passInput) passInput.value = 'demo-preview';
    signInLocalPreview({
      name: 'Mei Ling Tan',
      email: 'meiling@dhammavolunteer.org',
      role: 'Activity PIC',
      assignedActivities: ['ACT-001', 'ACT-005'],
    });
  });

  setupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    setupError?.classList.remove('is-visible');
    const name = document.getElementById('setup-name')?.value.trim() || '';
    const email = document.getElementById('setup-email')?.value.trim().toLowerCase() || '';
    const password = document.getElementById('setup-password')?.value || '';
    const submitBtn = document.getElementById('setup-submit-btn');

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating Admin...';
    }
    try {
      const res = await apiPost('setupFirstAdmin', { name, email, password });
      setSessionToken(res.token);
      await bootstrapLiveDashboard(res.user);
      showToast(`Welcome, ${res.user.name}. Super Admin account created.`);
    } catch (err) {
      if (setupError) {
        setupError.textContent = err.message || 'Could not create Super Admin account.';
        setupError.classList.add('is-visible');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Super Admin & Sign In';
      }
    }
  });

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = emailInput?.value.trim().toLowerCase();
    const pass = passInput?.value.trim();

    if (!email || !pass) {
      if (authError) {
        authError.textContent = 'Please enter both email address and password.';
        authError.classList.add('is-visible');
      }
      return;
    }

    authError?.classList.remove('is-visible');

    if (!isLiveBackendConfigured()) {
      const isPic = email.includes('meiling');
      signInLocalPreview({
        name: isPic ? 'Mei Ling Tan' : 'Wei Jie Tan',
        email,
        role: isPic ? 'Activity PIC' : 'Super Admin',
        assignedActivities: isPic ? ['ACT-001', 'ACT-005'] : null,
      });
      return;
    }

    const submitBtn = document.getElementById('login-submit-btn');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';
    }
    try {
      const res = await apiPost('login', { email, password: pass });
      setSessionToken(res.token);
      await bootstrapLiveDashboard(res.user);
      if (passInput) passInput.value = '';
      showToast(`Signed in as ${res.user.name} (${res.user.role}).`);
    } catch (err) {
      if (authError) {
        authError.textContent = err.message || 'Invalid credentials.';
        authError.classList.add('is-visible');
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In to Dashboard';
      }
    }
  });

  document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
    if (isLiveBackendConfigured() && getSessionToken()) {
      try {
        await apiPost('logout', { token: getSessionToken() });
      } catch {
        // Best-effort token invalidation
      }
    }
    clearSessionToken();
    currentUser = null;
    adminShell.style.display = 'none';
    authScreen.style.display = 'grid';
    sidebar?.classList.remove('is-open');
    refreshAuthConnectionUI();
  });

  // View Switching
  const viewNames = {
    overview: 'Dashboard Overview',
    activities: 'Activity Management',
    'form-builder': 'Custom Form Builder',
    participants: 'Participant Management',
    users: 'Coordinator Accounts',
  };

  function switchView(viewKey) {
    if (viewKey === 'users' && currentUser?.role !== 'Super Admin') {
      return;
    }
    document.querySelectorAll('.admin-view').forEach((v) => {
      v.classList.toggle('is-active', v.id === `view-${viewKey}`);
    });
    document.querySelectorAll('.sidebar-nav-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewKey);
    });
    if (topbarViewName) topbarViewName.textContent = viewNames[viewKey] || 'Dashboard';
    sidebar?.classList.remove('is-open');
  }

  refreshAuthConnectionUI();

  document.querySelectorAll('.sidebar-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-jump-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jumpView));
  });

  sidebarToggle?.addEventListener('click', () => {
    sidebar?.classList.toggle('is-open');
  });

  function getScopedActivities() {
    if (!currentUser?.assignedActivities) return activities;
    return activities.filter((a) => currentUser.assignedActivities.includes(a.activity_id));
  }

  function getScopedRegistrations() {
    const allowedIds = new Set(getScopedActivities().map((a) => a.activity_id));
    return registrations.filter((r) => allowedIds.has(r.activity_id));
  }

  function renderDashboardOverview() {
    const scopedActivities = getScopedActivities();
    const scopedRegistrations = getScopedRegistrations();

    const totalActivities = scopedActivities.length;
    const publishedCount = scopedActivities.filter((a) => a.visibility === 'Published').length;
    const upcomingCount = scopedActivities.filter((a) =>
      ['Registration Open', 'Published', 'Fully Booked'].includes(a.status),
    ).length;
    const totalParticipants = scopedActivities.reduce((sum, a) => sum + Number(a.registered_count || 0), 0);
    const completedCount = scopedActivities.filter((a) => a.status === 'Completed').length;

    const kpiGrid = document.getElementById('kpi-grid');
    if (kpiGrid) {
      const cards = [
        { label: 'Total Activities', value: totalActivities, note: `${currentUser?.role || 'Admin'} scope` },
        { label: 'Published Activities', value: publishedCount, note: 'Live on DVG Activity Hub' },
        { label: 'Upcoming Activities', value: upcomingCount, note: 'Active schedule' },
        { label: 'Total Participants', value: totalParticipants, note: 'Across all programmes' },
        { label: 'Completed Activities', value: completedCount, note: 'Archived programmes' },
      ];
      kpiGrid.innerHTML = cards
        .map(
          (c) => `
            <article class="kpi-card">
              <span class="kpi-label">${c.label}</span>
              <span class="kpi-number tabular-nums">${c.value}</span>
              <span class="kpi-note">${c.note}</span>
            </article>
          `,
        )
        .join('');
    }

    const actBody = document.getElementById('overview-activities-body');
    if (actBody) {
      actBody.innerHTML = scopedActivities
        .slice(0, 5)
        .map(
          (a) => `
            <tr>
              <td class="td-title">${escapeHtml(a.title)}</td>
              <td class="td-mono">${formatActivityDateRange(a.activity_date, a.activity_end_date)}</td>
              <td><span class="status-text ${getStatusClass(a.status)}">${escapeHtml(a.status)}</span></td>
              <td class="td-right td-mono">${a.registered_count} / ${a.capacity}</td>
            </tr>
          `,
        )
        .join('');
    }

    const regBody = document.getElementById('overview-registrations-body');
    if (regBody) {
      regBody.innerHTML = scopedRegistrations
        .slice(0, 5)
        .map((r) => {
          const act = activities.find((a) => a.activity_id === r.activity_id);
          return `
            <tr>
              <td class="td-mono">${escapeHtml(r.registration_id)}</td>
              <td class="td-title">${escapeHtml(r.participant_name)}</td>
              <td>${escapeHtml(act ? act.title : r.activity_id)}</td>
              <td><span class="status-text ${getStatusClass(r.registration_status)}">${escapeHtml(r.registration_status)}</span></td>
            </tr>
          `;
        })
        .join('');
    }
  }

  // ==========================================================================
  // STAGE 2: ACTIVITY MANAGEMENT (Full CRUD, Duplicate, Publish/Unpublish, Filter)
  // ==========================================================================
  const actSearchInput = document.getElementById('admin-activity-search');
  const actCategoryFilter = document.getElementById('admin-activity-category-filter');
  const actStatusFilter = document.getElementById('admin-activity-status-filter');
  const actVisibilityFilter = document.getElementById('admin-activity-visibility-filter');
  const actTableBody = document.getElementById('admin-activities-table');
  const actCountLabel = document.getElementById('admin-activity-count');

  function renderAdminActivities() {
    if (!actTableBody) return;
    const q = (actSearchInput?.value || '').trim().toLowerCase();
    const catVal = actCategoryFilter?.value || 'All';
    const statusVal = actStatusFilter?.value || 'All';
    const visVal = actVisibilityFilter?.value || 'All';

    const list = getScopedActivities().filter((a) => {
      const matchSearch =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.pic_name.toLowerCase().includes(q) ||
        a.venue.toLowerCase().includes(q) ||
        a.activity_id.toLowerCase().includes(q);
      const matchCat = catVal === 'All' || a.category === catVal;
      const matchStatus = statusVal === 'All' || a.status === statusVal;
      const matchVis = visVal === 'All' || a.visibility === visVal;
      return matchSearch && matchCat && matchStatus && matchVis;
    });

    if (actCountLabel) {
      actCountLabel.textContent = `${list.length} of ${getScopedActivities().length} activities shown`;
    }

    if (list.length === 0) {
      actTableBody.innerHTML = `
        <tr>
          <td colspan="9" style="text-align: center; padding: 36px; color: var(--muted);">
            No activities match your current search or filters.
          </td>
        </tr>
      `;
      return;
    }

    actTableBody.innerHTML = list
      .map((a) => {
        const isPublished = a.visibility === 'Published';
        const statusOptions = ACTIVITY_STATUSES.map(
          (st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`,
        ).join('');

        return `
          <tr>
            <td class="td-mono">${escapeHtml(a.activity_id)}</td>
            <td class="td-title">${escapeHtml(a.title)}</td>
            <td>${escapeHtml(a.category)}</td>
            <td class="td-mono">${
              a.activity_end_date && a.activity_end_date !== a.activity_date
                ? `${escapeHtml(a.activity_date)} &rarr; ${escapeHtml(a.activity_end_date)}`
                : escapeHtml(a.activity_date)
            }</td>
            <td>${escapeHtml(a.pic_name)}</td>
            <td class="td-right td-mono">${a.registered_count} / ${a.capacity}</td>
            <td>
              <span class="status-text ${isPublished ? 'status-text--open' : 'status-text--neutral'}">
                ${isPublished ? 'Published' : 'Draft'}
              </span>
            </td>
            <td>
              <select
                class="table-status-select"
                data-act-status="${escapeHtml(a.activity_id)}"
                aria-label="Change status for ${escapeHtml(a.title)}"
              >
                ${statusOptions}
              </select>
            </td>
            <td class="td-right">
              <div class="row-actions">
                <button type="button" class="icon-btn" data-act-view="${escapeHtml(a.activity_id)}">View</button>
                <button type="button" class="icon-btn" data-act-edit="${escapeHtml(a.activity_id)}">Edit</button>
                <button type="button" class="icon-btn" data-act-form="${escapeHtml(a.activity_id)}">Form</button>
                ${
                  isPublished
                    ? `<button type="button" class="icon-btn" data-act-share="${escapeHtml(a.activity_id)}">Share</button>`
                    : ''
                }
                <button type="button" class="icon-btn" data-act-duplicate="${escapeHtml(a.activity_id)}">Duplicate</button>
                <button type="button" class="icon-btn" data-act-toggle-pub="${escapeHtml(a.activity_id)}">
                  ${isPublished ? 'Unpublish' : 'Publish'}
                </button>
                <button type="button" class="icon-btn icon-btn--danger" data-act-delete="${escapeHtml(a.activity_id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  actSearchInput?.addEventListener('input', renderAdminActivities);
  actCategoryFilter?.addEventListener('change', renderAdminActivities);
  actStatusFilter?.addEventListener('change', renderAdminActivities);
  actVisibilityFilter?.addEventListener('change', renderAdminActivities);

  function openActivityFormModal(prefill = null) {
    const isEdit = Boolean(prefill);
    const titleText = isEdit
      ? `Edit Activity — ${prefill.activity_id}`
      : 'Create New Volunteer Activity';

    const defaults = prefill || {
      title: '',
      description: '',
      category: 'Community Welfare',
      poster: POSTER_PRESETS[0].url,
      activity_date: '2027-02-14',
      activity_end_date: '',
      start_time: '08:30',
      end_time: '12:30',
      venue: '',
      maps_url: '',
      organiser: 'Kelantan Dhamma Volunteer Group',
      pic_name: currentUser?.name || '',
      pic_phone: '',
      pic_email: currentUser?.email || '',
      registration_start: '2026-12-18',
      registration_deadline: '2027-02-10',
      capacity: 30,
      status: 'Draft',
      visibility: 'Draft',
      additional_info: '',
    };

    const initialPoster = defaults.poster || POSTER_PRESETS[0].url;
    const isInitialPreset = POSTER_PRESETS.some((p) => p.url === initialPoster);
    const isInitialUploaded = initialPoster.startsWith('data:image/');

    const presetOptions = POSTER_PRESETS.map(
      (p) => `<option value="${escapeHtml(p.url)}" ${initialPoster === p.url ? 'selected' : ''}>${escapeHtml(p.label)}</option>`,
    ).join('');

    openModal(
      titleText,
      `
        <form id="activity-crud-form" class="form-grid" style="margin-top: 0;" novalidate>
          <div class="form-group form-group--full" data-err-group="title">
            <label class="form-label" for="act-title">Activity Title <span class="req-mark">*</span></label>
            <input type="text" id="act-title" class="input-field" value="${escapeHtml(defaults.title)}" placeholder="e.g. Monthly Food Care Programme" required />
            <span class="field-error" data-err-msg="title"></span>
          </div>

          <div class="form-group form-group--full" data-err-group="description">
            <label class="form-label" for="act-description">Activity Description <span class="req-mark">*</span></label>
            <textarea id="act-description" class="textarea-field" rows="3" placeholder="Describe the programme objective and volunteer activities..." required>${escapeHtml(defaults.description)}</textarea>
            <span class="field-error" data-err-msg="description"></span>
          </div>

          <div class="form-group" data-err-group="category">
            <label class="form-label" for="act-category">Activity Category <span class="req-mark">*</span></label>
            <select id="act-category" class="select-field">
              ${ACTIVITY_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}" ${defaults.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
            <span class="field-error" data-err-msg="category"></span>
          </div>

          <div class="form-group" data-err-group="status">
            <label class="form-label" for="act-status">Activity Status <span class="req-mark">*</span></label>
            <select id="act-status" class="select-field">
              ${ACTIVITY_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${defaults.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
            </select>
            <span class="field-error" data-err-msg="status"></span>
          </div>

          <div class="form-group form-group--full">
            <label class="form-label" for="act-poster-preset">Activity Poster / Cover Image</label>
            <div class="poster-preview-row">
              <div class="poster-preview-thumb">
                <img id="act-poster-preview" src="${escapeHtml(sanitizeSafeUrl(initialPoster, true))}" alt="Poster preview" referrerpolicy="no-referrer" />
              </div>
              <div class="poster-controls-col">
                <div class="poster-upload-row">
                  <label for="act-poster-file" class="btn btn-secondary btn-sm poster-upload-btn">
                    Upload Image File
                  </label>
                  <input
                    type="file"
                    id="act-poster-file"
                    class="sr-only"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                  />
                  <span id="act-poster-status" class="poster-upload-hint">
                    ${isInitialUploaded ? 'Custom uploaded poster active' : 'JPG, PNG, or WebP (resized automatically)'}
                  </span>
                </div>
                <select id="act-poster-preset" class="select-field">
                  ${presetOptions}
                  <option value="uploaded" ${isInitialUploaded ? 'selected' : ''}>Uploaded Image File</option>
                  <option value="custom" ${!isInitialPreset && !isInitialUploaded ? 'selected' : ''}>Custom Image URL</option>
                </select>
                <input
                  type="url"
                  id="act-poster-url"
                  class="input-field"
                  value="${isInitialUploaded ? '' : escapeHtml(initialPoster)}"
                  placeholder="${isInitialUploaded ? 'Uploaded image active (or paste image URL to replace)' : 'Paste image path or URL'}"
                />
              </div>
            </div>
          </div>

          <div class="form-group" data-err-group="activity_date">
            <label class="form-label" for="act-date">Activity Start Date <span class="req-mark">*</span></label>
            <input type="date" id="act-date" class="input-field" value="${escapeHtml(defaults.activity_date)}" required />
            <span class="field-error" data-err-msg="activity_date"></span>
          </div>

          <div class="form-group" data-err-group="activity_end_date">
            <label class="form-label" for="act-end-date">Activity End Date (Multi-Day Optional)</label>
            <input
              type="date"
              id="act-end-date"
              class="input-field"
              value="${escapeHtml(defaults.activity_end_date || '')}"
              min="${escapeHtml(defaults.activity_date || '')}"
            />
            <span class="field-error" data-err-msg="activity_end_date"></span>
          </div>

          <div class="form-group" data-err-group="start_time">
            <label class="form-label" for="act-start-time">Start Time <span class="req-mark">*</span></label>
            <input type="time" id="act-start-time" class="input-field" value="${escapeHtml(defaults.start_time)}" required />
            <span class="field-error" data-err-msg="start_time"></span>
          </div>

          <div class="form-group" data-err-group="end_time">
            <label class="form-label" for="act-end-time">End Time <span class="req-mark">*</span></label>
            <input type="time" id="act-end-time" class="input-field" value="${escapeHtml(defaults.end_time)}" required />
            <span class="field-error" data-err-msg="end_time"></span>
          </div>

          <div class="form-group" data-err-group="registration_start">
            <label class="form-label" for="act-reg-start">Registration Start Date <span class="req-mark">*</span></label>
            <input type="date" id="act-reg-start" class="input-field" value="${escapeHtml(defaults.registration_start)}" required />
            <span class="field-error" data-err-msg="registration_start"></span>
          </div>

          <div class="form-group" data-err-group="registration_deadline">
            <label class="form-label" for="act-reg-deadline">Registration Closing Date <span class="req-mark">*</span></label>
            <input type="date" id="act-reg-deadline" class="input-field" value="${escapeHtml(defaults.registration_deadline)}" required />
            <span class="field-error" data-err-msg="registration_deadline"></span>
          </div>

          <div class="form-group" data-err-group="capacity">
            <label class="form-label" for="act-capacity">Maximum Participant Capacity <span class="req-mark">*</span></label>
            <input type="number" id="act-capacity" class="input-field" min="1" max="5000" value="${escapeHtml(defaults.capacity)}" required />
            <span class="field-error" data-err-msg="capacity"></span>
          </div>

          <div class="form-group" data-err-group="venue">
            <label class="form-label" for="act-venue">Venue / Location <span class="req-mark">*</span></label>
            <input type="text" id="act-venue" class="input-field" value="${escapeHtml(defaults.venue)}" placeholder="e.g. Harmony Community Pavilion, Kota Bharu" required />
            <span class="field-error" data-err-msg="venue"></span>
          </div>

          <div class="form-group" data-err-group="maps_url">
            <label class="form-label" for="act-maps-url">Google Maps URL</label>
            <input type="url" id="act-maps-url" class="input-field" value="${escapeHtml(defaults.maps_url)}" placeholder="https://maps.google.com/?q=..." />
            <span class="field-error" data-err-msg="maps_url"></span>
          </div>

          <div class="form-group" data-err-group="organiser">
            <label class="form-label" for="act-organiser">Organiser <span class="req-mark">*</span></label>
            <input type="text" id="act-organiser" class="input-field" value="${escapeHtml(defaults.organiser)}" required />
            <span class="field-error" data-err-msg="organiser"></span>
          </div>

          <div class="form-group" data-err-group="pic_name">
            <label class="form-label" for="act-pic-name">Programme PIC Name <span class="req-mark">*</span></label>
            <input type="text" id="act-pic-name" class="input-field" value="${escapeHtml(defaults.pic_name)}" required />
            <span class="field-error" data-err-msg="pic_name"></span>
          </div>

          <div class="form-group" data-err-group="pic_phone">
            <label class="form-label" for="act-pic-phone">PIC Contact Number <span class="req-mark">*</span></label>
            <input type="tel" id="act-pic-phone" class="input-field" value="${escapeHtml(defaults.pic_phone)}" placeholder="+60 12-345 6789" required />
            <span class="field-error" data-err-msg="pic_phone"></span>
          </div>

          <div class="form-group" data-err-group="pic_email">
            <label class="form-label" for="act-pic-email">PIC Email <span class="req-mark">*</span></label>
            <input type="email" id="act-pic-email" class="input-field" value="${escapeHtml(defaults.pic_email)}" placeholder="pic@dhammavolunteer.org" required />
            <span class="field-error" data-err-msg="pic_email"></span>
          </div>

          <div class="form-group form-group--full">
            <label class="form-label" for="act-additional-info">Additional Information</label>
            <textarea id="act-additional-info" class="textarea-field" rows="2" placeholder="Attire reminders, items to bring, or parking notes...">${escapeHtml(defaults.additional_info)}</textarea>
          </div>

          <div class="form-group form-group--full">
            <label class="choice-item">
              <input type="checkbox" id="act-publish-now" ${defaults.visibility === 'Published' ? 'checked' : ''} />
              <span>Publish this activity immediately to the public DVG Activity Hub</span>
            </label>
          </div>
        </form>
      `,
      `
        <button type="button" class="btn btn-secondary btn-sm" id="modal-cancel-act">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="modal-save-act">${isEdit ? 'Save Changes' : 'Create Activity'}</button>
      `,
      true,
    );

    const presetEl = document.getElementById('act-poster-preset');
    const urlEl = document.getElementById('act-poster-url');
    const fileEl = document.getElementById('act-poster-file');
    const posterStatusEl = document.getElementById('act-poster-status');
    const previewImg = document.getElementById('act-poster-preview');
    let activePosterValue = initialPoster;

    const setPosterStatus = (text, isError = false) => {
      if (!posterStatusEl) return;
      posterStatusEl.textContent = text;
      posterStatusEl.classList.toggle('is-error', isError);
    };

    const compressPosterFile = (file) =>
      new Promise((resolve, reject) => {
        if (!file.type.startsWith('image/')) {
          reject(new Error('Please select a valid image file (JPG, PNG, WebP, or GIF).'));
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          reject(new Error('Image must be smaller than 10 MB.'));
          return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read the selected image file.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
          img.onload = () => {
            const maxDim = 1200;
            let width = img.naturalWidth || img.width;
            let height = img.naturalHeight || img.height;

            if (width > maxDim || height > maxDim) {
              if (width >= height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve({ dataUrl: String(reader.result), width, height });
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);

            let dataUrl = '';
            if (file.type === 'image/png') {
              const pngUrl = canvas.toDataURL('image/png');
              dataUrl = pngUrl.length <= 350000 ? pngUrl : canvas.toDataURL('image/jpeg', 0.84);
            } else {
              dataUrl = canvas.toDataURL('image/jpeg', 0.84);
            }
            resolve({ dataUrl, width, height });
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

    fileEl?.addEventListener('change', async () => {
      const file = fileEl.files?.[0];
      if (!file) return;
      setPosterStatus('Processing image...');
      try {
        const { dataUrl, width, height } = await compressPosterFile(file);
        activePosterValue = dataUrl;
        if (previewImg) previewImg.src = dataUrl;
        if (presetEl) presetEl.value = 'uploaded';
        if (urlEl) {
          urlEl.value = '';
          urlEl.placeholder = 'Uploaded image active (or paste image URL to replace)';
        }
        const approxKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
        setPosterStatus(`Uploaded: ${file.name} (${width}×${height}, ~${approxKb} KB)`);
        showToast('Poster image uploaded and ready.');
      } catch (err) {
        setPosterStatus(err.message || 'Could not process image.', true);
        showToast(err.message || 'Could not upload image.');
      } finally {
        fileEl.value = '';
      }
    });

    presetEl?.addEventListener('change', () => {
      if (presetEl.value !== 'custom' && presetEl.value !== 'uploaded') {
        activePosterValue = presetEl.value;
        if (urlEl) {
          urlEl.value = presetEl.value;
          urlEl.placeholder = 'Paste image path or URL';
        }
        if (previewImg) previewImg.src = presetEl.value;
        setPosterStatus('JPG, PNG, or WebP (resized automatically)');
      } else if (presetEl.value === 'custom' && urlEl) {
        urlEl.focus();
      }
    });

    urlEl?.addEventListener('input', () => {
      const typed = urlEl.value.trim();
      if (typed) {
        const safe = sanitizeSafeUrl(typed, true);
        activePosterValue = safe;
        if (previewImg && safe) previewImg.src = safe;
        if (presetEl) presetEl.value = 'custom';
        setPosterStatus(safe ? 'Using custom image URL' : 'Enter a valid http:// or https:// image URL', !safe);
      }
    });

    const startDateEl = document.getElementById('act-date');
    const endDateEl = document.getElementById('act-end-date');
    startDateEl?.addEventListener('change', () => {
      if (endDateEl) {
        endDateEl.min = startDateEl.value || '';
        if (endDateEl.value && startDateEl.value && endDateEl.value < startDateEl.value) {
          endDateEl.value = startDateEl.value;
        }
      }
    });

    document.getElementById('modal-cancel-act')?.addEventListener('click', closeModal);
    document.getElementById('modal-save-act')?.addEventListener('click', async () => {
      const formEl = document.getElementById('activity-crud-form');
      if (!formEl) return;

      const publishChecked = Boolean(document.getElementById('act-publish-now')?.checked);
      let chosenStatus = document.getElementById('act-status')?.value || 'Draft';
      if (publishChecked && chosenStatus === 'Draft') {
        chosenStatus = 'Registration Open';
      }

      const typedUrl = urlEl?.value.trim() || '';
      const resolvedPoster = typedUrl || activePosterValue || POSTER_PRESETS[0].url;
      const startDateVal = startDateEl?.value || '';
      const endDateRaw = endDateEl?.value || '';
      const endDateVal = endDateRaw && endDateRaw !== startDateVal ? endDateRaw : '';

      const payload = {
        ...(isEdit ? { activity_id: prefill.activity_id } : {}),
        title: document.getElementById('act-title')?.value.trim() || '',
        description: document.getElementById('act-description')?.value.trim() || '',
        category: document.getElementById('act-category')?.value || '',
        poster: resolvedPoster,
        activity_date: startDateVal,
        activity_end_date: endDateVal,
        start_time: document.getElementById('act-start-time')?.value || '',
        end_time: document.getElementById('act-end-time')?.value || '',
        venue: document.getElementById('act-venue')?.value.trim() || '',
        maps_url: document.getElementById('act-maps-url')?.value.trim() || '',
        organiser: document.getElementById('act-organiser')?.value.trim() || '',
        pic_name: document.getElementById('act-pic-name')?.value.trim() || '',
        pic_phone: document.getElementById('act-pic-phone')?.value.trim() || '',
        pic_email: document.getElementById('act-pic-email')?.value.trim() || '',
        registration_start: document.getElementById('act-reg-start')?.value || '',
        registration_deadline: document.getElementById('act-reg-deadline')?.value || '',
        capacity: Number(document.getElementById('act-capacity')?.value || 0),
        status: chosenStatus,
        visibility: publishChecked ? 'Published' : 'Draft',
        additional_info: document.getElementById('act-additional-info')?.value.trim() || '',
      };

      // Clear previous errors
      formEl.querySelectorAll('[data-err-group]').forEach((grp) => {
        grp.classList.remove('has-error');
      });

      const validation = validateActivityPayload(payload);
      if (!validation.valid) {
        Object.entries(validation.errors).forEach(([key, msg]) => {
          const grp = formEl.querySelector(`[data-err-group="${key}"]`);
          const msgEl = formEl.querySelector(`[data-err-msg="${key}"]`);
          if (grp) grp.classList.add('has-error');
          if (msgEl) msgEl.textContent = msg;
        });
        showToast('Please fix the highlighted validation errors.');
        return;
      }

      if (isLiveBackendConfigured()) {
        const saveBtn = document.getElementById('modal-save-act');
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving...';
        }
        try {
          const res = await apiPost('saveActivity', { activity: payload });
          const savedAct = res.activity;
          if (isEdit) {
            const idx = activities.findIndex((a) => a.activity_id === savedAct.activity_id);
            if (idx !== -1) activities[idx] = savedAct;
          } else {
            activities.unshift(savedAct);
            if (res.fields) liveFormConfigs[savedAct.activity_id] = res.fields;
            if (currentUser?.assignedActivities) {
              currentUser.assignedActivities.push(savedAct.activity_id);
            }
          }
          closeModal();
          refreshAllViews();
          showToast(isEdit ? `Updated "${savedAct.title}" in Google Sheets.` : `Created ${savedAct.activity_id} in Google Sheets.`);
        } catch (err) {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = isEdit ? 'Save Changes' : 'Create Activity';
          }
          showToast(err.message || 'Could not save activity.');
        }
        return;
      }

      if (isEdit) {
        const idx = activities.findIndex((a) => a.activity_id === prefill.activity_id);
        if (idx !== -1) {
          activities[idx] = {
            ...activities[idx],
            ...payload,
            updated_at: new Date().toISOString(),
          };
        }
        closeModal();
        refreshAllViews();
        showToast(`Updated "${payload.title}".`);
      } else {
        const newId = generateNextActivityId(activities);
        const newActivity = {
          activity_id: newId,
          ...payload,
          registered_count: 0,
          featured: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        activities.unshift(newActivity);

        const configs = getFormConfigs();
        if (!configs[newId]) {
          const template = configs['ACT-001'] || [];
          configs[newId] = template.map((f, i) => ({
            ...f,
            field_id: `F-${newId.replace('ACT-', '')}${i + 1}`,
            field_options: [...(f.field_options || [])],
          }));
          saveFormConfigs(configs);
        }

        if (currentUser?.assignedActivities) {
          currentUser.assignedActivities.push(newId);
        }

        closeModal();
        refreshAllViews();
        showToast(`Created ${newId}: "${payload.title}".`);
      }
    });
  }

  document.getElementById('create-activity-btn')?.addEventListener('click', () => openActivityFormModal());
  document.getElementById('topbar-new-activity-btn')?.addEventListener('click', () => {
    switchView('activities');
    openActivityFormModal();
  });

  actTableBody?.addEventListener('change', async (e) => {
    const statusSel = e.target.closest('[data-act-status]');
    if (!statusSel) return;
    const actId = statusSel.dataset.actStatus;
    const act = activities.find((a) => a.activity_id === actId);
    if (!act) return;
    const prevStatus = act.status;
    const nextStatus = statusSel.value;

    if (isLiveBackendConfigured()) {
      try {
        const res = await apiPost('updateActivityStatus', { activity_id: actId, status: nextStatus });
        const idx = activities.findIndex((a) => a.activity_id === actId);
        if (idx !== -1 && res.activity) activities[idx] = res.activity;
        refreshAllViews();
        showToast(`Status for ${actId} updated to "${nextStatus}".`);
      } catch (err) {
        statusSel.value = prevStatus;
        showToast(err.message || 'Status update failed.');
      }
      return;
    }

    act.status = nextStatus;
    if (act.status === 'Draft') {
      act.visibility = 'Draft';
    }
    act.updated_at = new Date().toISOString();
    refreshAllViews();
    showToast(`Status for ${act.activity_id} changed to "${act.status}".`);
  });

  actTableBody?.addEventListener('click', async (e) => {
    const viewBtn = e.target.closest('[data-act-view]');
    const editBtn = e.target.closest('[data-act-edit]');
    const formBtn = e.target.closest('[data-act-form]');
    const shareBtn = e.target.closest('[data-act-share]');
    const dupBtn = e.target.closest('[data-act-duplicate]');
    const pubBtn = e.target.closest('[data-act-toggle-pub]');
    const delBtn = e.target.closest('[data-act-delete]');

    if (shareBtn) {
      const act = activities.find((a) => a.activity_id === shareBtn.dataset.actShare);
      if (act) openShareFormModal(act);
    } else if (viewBtn) {
      const act = activities.find((a) => a.activity_id === viewBtn.dataset.actView);
      if (!act) return;
      openModal(
        `${act.activity_id} — ${act.title}`,
        `
          <div style="display: flex; flex-direction: column; gap: 14px; font-size: 14px;">
            <p style="margin: 0; color: var(--muted);">${escapeHtml(act.description)}</p>
            <div class="detail-facts">
              <div><span class="fact-label">Category</span><span class="fact-value">${escapeHtml(act.category)}</span></div>
              <div><span class="fact-label">Visibility &amp; Status</span><span class="fact-value">${escapeHtml(act.visibility)} &middot; ${escapeHtml(act.status)}</span></div>
              <div><span class="fact-label">Schedule</span><span class="fact-value tabular-nums">${formatActivityDateRange(act.activity_date, act.activity_end_date)} &middot; ${formatTimeRange(act.start_time, act.end_time)}</span></div>
              <div><span class="fact-label">Registration Window</span><span class="fact-value tabular-nums">${escapeHtml(act.registration_start)} to ${escapeHtml(act.registration_deadline)}</span></div>
              <div><span class="fact-label">Venue</span><span class="fact-value">${escapeHtml(act.venue)}</span></div>
              <div><span class="fact-label">Organiser</span><span class="fact-value">${escapeHtml(act.organiser)}</span></div>
              <div><span class="fact-label">Programme PIC</span><span class="fact-value">${escapeHtml(act.pic_name)} &middot; ${escapeHtml(act.pic_phone)}</span></div>
              <div><span class="fact-label">Capacity</span><span class="fact-value tabular-nums">${act.registered_count} / ${act.capacity} registered</span></div>
            </div>
            ${act.additional_info ? `<p style="margin: 0; font-size: 13.5px; color: var(--charcoal-soft);"><strong>Additional Info:</strong> ${escapeHtml(act.additional_info)}</p>` : ''}
          </div>
        `,
        `
          ${
            act.visibility === 'Published'
              ? `<button type="button" class="btn btn-secondary btn-sm" id="modal-share-act">Share Form Link</button>
                 <a href="/activity.html?id=${encodeURIComponent(act.activity_id)}" class="btn btn-secondary btn-sm">Open Registration Form</a>`
              : ''
          }
          <button type="button" class="btn btn-primary btn-sm" id="modal-close-view">Done</button>
        `,
        true,
      );
      document.getElementById('modal-share-act')?.addEventListener('click', () => {
        closeModal();
        openShareFormModal(act);
      });
      document.getElementById('modal-close-view')?.addEventListener('click', closeModal);
    } else if (editBtn) {
      const act = activities.find((a) => a.activity_id === editBtn.dataset.actEdit);
      if (act) openActivityFormModal(act);
    } else if (formBtn) {
      switchView('form-builder');
      formBuilderApi?.selectActivity(formBtn.dataset.actForm);
    } else if (dupBtn) {
      const source = activities.find((a) => a.activity_id === dupBtn.dataset.actDuplicate);
      if (!source) return;

      if (isLiveBackendConfigured()) {
        try {
          const res = await apiPost('duplicateActivity', { activity_id: source.activity_id });
          activities.unshift(res.activity);
          if (res.fields) liveFormConfigs[res.activity.activity_id] = res.fields;
          if (currentUser?.assignedActivities) {
            currentUser.assignedActivities.push(res.activity.activity_id);
          }
          refreshAllViews();
          showToast(`Duplicated as ${res.activity.activity_id} (Draft).`);
        } catch (err) {
          showToast(err.message || 'Could not duplicate activity.');
        }
        return;
      }

      const copyId = generateNextActivityId(activities);
      const duplicated = {
        ...JSON.parse(JSON.stringify(source)),
        activity_id: copyId,
        title: `${source.title} (Copy)`,
        registered_count: 0,
        status: 'Draft',
        visibility: 'Draft',
        featured: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      activities.unshift(duplicated);

      const configs = getFormConfigs();
      if (configs[source.activity_id]) {
        configs[copyId] = JSON.parse(JSON.stringify(configs[source.activity_id]));
        saveFormConfigs(configs);
      }
      if (currentUser?.assignedActivities) {
        currentUser.assignedActivities.push(copyId);
      }

      refreshAllViews();
      showToast(`Duplicated as ${copyId} (Draft).`);
    } else if (pubBtn) {
      const act = activities.find((a) => a.activity_id === pubBtn.dataset.actTogglePub);
      if (!act) return;

      if (isLiveBackendConfigured()) {
        try {
          const res = await apiPost('togglePublish', { activity_id: act.activity_id });
          const idx = activities.findIndex((a) => a.activity_id === act.activity_id);
          if (idx !== -1 && res.activity) activities[idx] = res.activity;
          refreshAllViews();
          const nowPub = res.activity?.visibility === 'Published';
          showToast(
            nowPub
              ? `"${act.title}" is now published on the DVG Activity Hub.`
              : `"${act.title}" has been unpublished.`,
          );
        } catch (err) {
          showToast(err.message || 'Could not change visibility.');
        }
        return;
      }

      const willPublish = act.visibility !== 'Published';
      act.visibility = willPublish ? 'Published' : 'Draft';
      if (willPublish && act.status === 'Draft') {
        act.status = 'Registration Open';
      } else if (!willPublish && act.status === 'Registration Open') {
        act.status = 'Draft';
      }
      act.updated_at = new Date().toISOString();
      refreshAllViews();
      showToast(
        willPublish
          ? `"${act.title}" is now published on the DVG Activity Hub.`
          : `"${act.title}" has been unpublished.`,
      );
    } else if (delBtn) {
      const act = activities.find((a) => a.activity_id === delBtn.dataset.actDelete);
      if (!act) return;
      openModal(
        'Confirm Activity Deletion',
        `
          <p style="margin: 0 0 10px; font-size: 14.5px;">
            Are you sure you want to delete <strong>${escapeHtml(act.title)}</strong> (<span class="td-mono">${escapeHtml(act.activity_id)}</span>)?
          </p>
          <p style="margin: 0; font-size: 13.5px; color: var(--muted);">
            This removes the activity profile and its form configuration from your dashboard list.
          </p>
        `,
        `
          <button type="button" class="btn btn-secondary btn-sm" id="modal-cancel-del">Cancel</button>
          <button type="button" class="btn btn-sm" id="modal-confirm-del" style="background: var(--status-closed); color: #fff;">Delete Activity</button>
        `,
      );
      document.getElementById('modal-cancel-del')?.addEventListener('click', closeModal);
      document.getElementById('modal-confirm-del')?.addEventListener('click', async () => {
        if (isLiveBackendConfigured()) {
          try {
            await apiPost('deleteActivity', { activity_id: act.activity_id });
            activities = activities.filter((item) => item.activity_id !== act.activity_id);
            delete liveFormConfigs[act.activity_id];
            closeModal();
            refreshAllViews();
            showToast(`Deleted "${act.title}".`);
          } catch (err) {
            showToast(err.message || 'Could not delete activity.');
          }
          return;
        }
        activities = activities.filter((item) => item.activity_id !== act.activity_id);
        const configs = getFormConfigs();
        delete configs[act.activity_id];
        saveFormConfigs(configs);
        closeModal();
        refreshAllViews();
        showToast(`Deleted "${act.title}".`);
      });
    }
  });

  // ==========================================================================
  // STAGE 5: PARTICIPANT MANAGEMENT (Filter, Status, Waitlist, Cancel, Delete, CSV, Print)
  // ==========================================================================
  const REGISTRATION_STATUSES = ['Confirmed', 'Pending', 'Waitlisted', 'Cancelled'];
  const ACTIVE_SPOT_STATUSES = new Set(['Confirmed', 'Pending']);

  const partSearch = document.getElementById('participant-search-input');
  const partActivityFilter = document.getElementById('participant-activity-filter');
  const partStatusFilter = document.getElementById('participant-status-filter');
  const partDateFilter = document.getElementById('participant-date-filter');
  const partResetBtn = document.getElementById('participant-reset-filters');
  const partTableBody = document.getElementById('participants-table-body');
  const partCountLabel = document.getElementById('participant-count-label');

  function syncParticipantActivityDropdown() {
    if (!partActivityFilter) return;
    const prev = partActivityFilter.value || 'All';
    const scoped = getScopedActivities();
    partActivityFilter.innerHTML =
      '<option value="All">All Activities</option>' +
      scoped.map((a) => `<option value="${escapeHtml(a.activity_id)}">${escapeHtml(a.title)}</option>`).join('');
    if (scoped.some((a) => a.activity_id === prev)) {
      partActivityFilter.value = prev;
    } else {
      partActivityFilter.value = 'All';
    }
  }

  function getFilteredParticipants() {
    const q = (partSearch?.value || '').trim().toLowerCase();
    const actVal = partActivityFilter?.value || 'All';
    const statusVal = partStatusFilter?.value || 'All';
    const dateVal = partDateFilter?.value || '';

    return getScopedRegistrations().filter((r) => {
      const dataStr = Object.values(r.participant_data || {})
        .flat()
        .join(' ')
        .toLowerCase();
      const matchSearch =
        !q ||
        r.participant_name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        String(r.phone || '').toLowerCase().includes(q) ||
        r.registration_id.toLowerCase().includes(q) ||
        dataStr.includes(q);
      const matchAct = actVal === 'All' || r.activity_id === actVal;
      const matchStatus = statusVal === 'All' || r.registration_status === statusVal;
      const matchDate = !dateVal || r.registration_date === dateVal;
      return matchSearch && matchAct && matchStatus && matchDate;
    });
  }

  function adjustActivityCapacityDelta(activityId, oldStatus, newStatus) {
    const act = activities.find((a) => a.activity_id === activityId);
    if (!act) return;

    const wasActive = ACTIVE_SPOT_STATUSES.has(oldStatus);
    const isNowActive = ACTIVE_SPOT_STATUSES.has(newStatus);
    if (wasActive === isNowActive) return;

    const currentCount = Number(act.registered_count || 0);
    act.registered_count = Math.max(0, currentCount + (isNowActive ? 1 : -1));

    if (act.registered_count >= act.capacity && act.status === 'Registration Open') {
      act.status = 'Fully Booked';
    } else if (act.registered_count < act.capacity && act.status === 'Fully Booked') {
      act.status = 'Registration Open';
    }
    act.updated_at = new Date().toISOString();
  }

  async function updateRegistrationStatus(regId, nextStatus) {
    const reg = registrations.find((r) => r.registration_id === regId);
    if (!reg || reg.registration_status === nextStatus) return;

    if (isLiveBackendConfigured()) {
      try {
        const res = await apiPost('updateRegistrationStatus', {
          registration_id: regId,
          status: nextStatus,
        });
        reg.registration_status = nextStatus;
        if (res.activity) {
          const actIdx = activities.findIndex((a) => a.activity_id === res.activity.activity_id);
          if (actIdx !== -1) activities[actIdx] = res.activity;
        }
        renderDashboardOverview();
        renderAdminActivities();
        renderParticipants();
        showToast(`Updated ${reg.registration_id} status to "${nextStatus}".`);
      } catch (err) {
        renderParticipants();
        showToast(err.message || 'Could not update participant status.');
      }
      return;
    }

    const prevStatus = reg.registration_status;
    reg.registration_status = nextStatus;
    adjustActivityCapacityDelta(reg.activity_id, prevStatus, nextStatus);

    saveRegistrations(registrations);
    saveActivities(activities);
    renderDashboardOverview();
    renderAdminActivities();
    renderParticipants();
    showToast(`Updated ${reg.registration_id} status to "${nextStatus}".`);
  }

  function renderParticipants() {
    if (!partTableBody) return;
    const list = getFilteredParticipants();

    if (partCountLabel) {
      const confirmedCount = list.filter((r) => r.registration_status === 'Confirmed').length;
      const waitlistCount = list.filter((r) => r.registration_status === 'Waitlisted').length;
      partCountLabel.textContent = `${list.length} record${list.length === 1 ? '' : 's'} (${confirmedCount} Confirmed · ${waitlistCount} Waitlisted)`;
    }

    if (list.length === 0) {
      partTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 32px; color: var(--muted);">No participant records match your filter.</td></tr>`;
      return;
    }

    partTableBody.innerHTML = list
      .map((r) => {
        const act = activities.find((a) => a.activity_id === r.activity_id);
        const hasOpenSpot = act && Number(act.registered_count) < Number(act.capacity);
        const statusOptions = REGISTRATION_STATUSES.map(
          (st) => `<option value="${st}" ${r.registration_status === st ? 'selected' : ''}>${st}</option>`,
        ).join('');

        return `
          <tr>
            <td class="td-mono">${escapeHtml(r.registration_id)}</td>
            <td class="td-title">${escapeHtml(r.participant_name)}</td>
            <td>${escapeHtml(r.email)}<br/><span style="font-size: 12px; color: var(--muted);">${escapeHtml(r.phone)}</span></td>
            <td>${escapeHtml(act ? act.title : r.activity_id)}</td>
            <td class="td-mono">${escapeHtml(r.registration_date)}</td>
            <td>
              <select
                class="table-status-select ${getStatusClass(r.registration_status)}"
                data-part-status="${escapeHtml(r.registration_id)}"
                aria-label="Update registration status for ${escapeHtml(r.participant_name)}"
              >
                ${statusOptions}
              </select>
            </td>
            <td class="td-right no-print">
              <div class="row-actions">
                ${
                  r.registration_status === 'Waitlisted' && hasOpenSpot
                    ? `<button type="button" class="icon-btn" data-part-promote="${escapeHtml(r.registration_id)}">Promote</button>`
                    : ''
                }
                <button type="button" class="icon-btn" data-part-view="${escapeHtml(r.registration_id)}">Details</button>
                <button type="button" class="icon-btn icon-btn--danger" data-part-delete="${escapeHtml(r.registration_id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  partSearch?.addEventListener('input', renderParticipants);
  partActivityFilter?.addEventListener('change', renderParticipants);
  partStatusFilter?.addEventListener('change', renderParticipants);
  partDateFilter?.addEventListener('change', renderParticipants);

  partResetBtn?.addEventListener('click', () => {
    if (partSearch) partSearch.value = '';
    if (partActivityFilter) partActivityFilter.value = 'All';
    if (partStatusFilter) partStatusFilter.value = 'All';
    if (partDateFilter) partDateFilter.value = '';
    renderParticipants();
  });

  partTableBody?.addEventListener('change', (e) => {
    const statusSel = e.target.closest('[data-part-status]');
    if (!statusSel) return;
    updateRegistrationStatus(statusSel.dataset.partStatus, statusSel.value);
  });

  partTableBody?.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('[data-part-view]');
    const promoteBtn = e.target.closest('[data-part-promote]');
    const delBtn = e.target.closest('[data-part-delete]');

    if (promoteBtn) {
      updateRegistrationStatus(promoteBtn.dataset.partPromote, 'Confirmed');
      return;
    }

    if (viewBtn) {
      const reg = registrations.find((r) => r.registration_id === viewBtn.dataset.partView);
      if (!reg) return;
      const act = activities.find((a) => a.activity_id === reg.activity_id);

      const rowsHtml = Object.entries(reg.participant_data || {})
        .map(([k, v]) => {
          const displayVal = Array.isArray(v) ? v.join(', ') : v;
          return `<div><span class="fact-label">${escapeHtml(k)}</span><span class="fact-value">${escapeHtml(displayVal || '—')}</span></div>`;
        })
        .join('');

      const statusOptions = REGISTRATION_STATUSES.map(
        (st) => `<option value="${st}" ${reg.registration_status === st ? 'selected' : ''}>${st}</option>`,
      ).join('');

      openModal(
        `Participant Record — ${reg.registration_id}`,
        `
          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div class="meta-line">
              <span>${escapeHtml(act ? act.title : reg.activity_id)}</span>
              <span class="meta-sep" aria-hidden="true">&middot;</span>
              <span class="td-mono">${escapeHtml(reg.registration_date)}</span>
            </div>

            <div class="form-group" style="max-width: 240px;">
              <label class="form-label" for="modal-part-status-select">Registration Status</label>
              <select id="modal-part-status-select" class="select-field">${statusOptions}</select>
            </div>

            <div class="detail-facts">${rowsHtml}</div>
          </div>
        `,
        `
          <button type="button" class="btn btn-secondary btn-sm" id="modal-part-close">Close</button>
          <button type="button" class="btn btn-primary btn-sm" id="modal-part-save-status">Save Status</button>
        `,
      );

      document.getElementById('modal-part-close')?.addEventListener('click', closeModal);
      document.getElementById('modal-part-save-status')?.addEventListener('click', () => {
        const nextSt = document.getElementById('modal-part-status-select')?.value;
        closeModal();
        if (nextSt) updateRegistrationStatus(reg.registration_id, nextSt);
      });
    } else if (delBtn) {
      const reg = registrations.find((r) => r.registration_id === delBtn.dataset.partDelete);
      if (!reg) return;
      openModal(
        'Confirm Participant Removal',
        `
          <p style="margin: 0 0 10px; font-size: 14.5px;">
            Remove registration <strong>${escapeHtml(reg.registration_id)}</strong> for <strong>${escapeHtml(reg.participant_name)}</strong>?
          </p>
          <p style="margin: 0; font-size: 13.5px; color: var(--muted);">
            If this registration was Confirmed or Pending, one spot will be freed on the activity capacity counter.
          </p>
        `,
        `
          <button type="button" class="btn btn-secondary btn-sm" id="modal-cancel-part-del">Cancel</button>
          <button type="button" class="btn btn-sm" id="modal-confirm-part-del" style="background: var(--status-closed); color: #fff;">Delete Record</button>
        `,
      );
      document.getElementById('modal-cancel-part-del')?.addEventListener('click', closeModal);
      document.getElementById('modal-confirm-part-del')?.addEventListener('click', async () => {
        if (isLiveBackendConfigured()) {
          try {
            const res = await apiPost('deleteRegistration', { registration_id: reg.registration_id });
            registrations = registrations.filter((r) => r.registration_id !== reg.registration_id);
            if (res.activity) {
              const actIdx = activities.findIndex((a) => a.activity_id === res.activity.activity_id);
              if (actIdx !== -1) activities[actIdx] = res.activity;
            }
            closeModal();
            renderDashboardOverview();
            renderAdminActivities();
            renderParticipants();
            showToast(`Deleted registration ${reg.registration_id}.`);
          } catch (err) {
            showToast(err.message || 'Could not delete registration.');
          }
          return;
        }

        const idx = registrations.findIndex((r) => r.registration_id === reg.registration_id);
        if (idx !== -1) {
          adjustActivityCapacityDelta(reg.activity_id, reg.registration_status, 'Cancelled');
          registrations.splice(idx, 1);
          saveRegistrations(registrations);
          saveActivities(activities);
        }
        closeModal();
        renderDashboardOverview();
        renderAdminActivities();
        renderParticipants();
        showToast(`Deleted registration ${reg.registration_id}.`);
      });
    }
  });

  document.getElementById('print-participants-btn')?.addEventListener('click', () => {
    const metaEl = document.getElementById('participant-print-meta');
    if (metaEl) {
      const actText = partActivityFilter?.selectedOptions?.[0]?.textContent || 'All Activities';
      const stText = partStatusFilter?.value || 'All';
      const printedOn = new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      metaEl.textContent = `Activity: ${actText} · Status: ${stText} · Printed ${printedOn}`;
    }
    window.print();
  });

  document.getElementById('export-csv-btn')?.addEventListener('click', () => {
    const list = getFilteredParticipants();
    if (list.length === 0) {
      showToast('No participant records to export under the current filter.');
      return;
    }

    const customKeys = [];
    list.forEach((r) => {
      Object.keys(r.participant_data || {}).forEach((k) => {
        if (!customKeys.includes(k)) customKeys.push(k);
      });
    });

    const headers = [
      'Registration ID',
      'Activity ID',
      'Activity Title',
      'Participant Name',
      'Email',
      'Phone',
      'Registration Date',
      'Registration Status',
      ...customKeys,
    ];

    const escapeCsvCell = (value) => {
      const str = Array.isArray(value) ? value.join('; ') : String(value ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = list.map((r) => {
      const act = activities.find((a) => a.activity_id === r.activity_id);
      const baseCols = [
        r.registration_id,
        r.activity_id,
        act ? act.title : r.activity_id,
        r.participant_name,
        r.email,
        r.phone,
        r.registration_date,
        r.registration_status,
      ];
      const extraCols = customKeys.map((k) => r.participant_data?.[k] ?? '');
      return [...baseCols, ...extraCols].map(escapeCsvCell).join(',');
    });

    const csvContent = `\uFEFF${headers.map(escapeCsvCell).join(',')}\r\n${rows.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `dvg-participants-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`Exported ${list.length} participant record${list.length === 1 ? '' : 's'} to CSV.`);
  });

  // ==========================================================================
  // STAGE 6: COORDINATOR ACCOUNTS (SUPER ADMIN ONLY)
  // ==========================================================================
  const usersTableBody = document.getElementById('users-table-body');
  const usersCountLabel = document.getElementById('users-count-label');

  function renderUsersView() {
    if (!usersTableBody || currentUser?.role !== 'Super Admin') return;
    if (usersCountLabel) {
      usersCountLabel.textContent = `${usersList.length} coordinator account${usersList.length === 1 ? '' : 's'}`;
    }
    if (usersList.length === 0) {
      usersTableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 32px; color: var(--muted);">No coordinator accounts found.</td></tr>`;
      return;
    }

    usersTableBody.innerHTML = usersList
      .map((u) => {
        const assignedText =
          u.role === 'Super Admin'
            ? 'All Activities'
            : (u.assigned_activities || []).length
              ? u.assigned_activities.join(', ')
              : 'None assigned';
        const statusCls = u.account_status === 'Active' ? 'status-text--open' : 'status-text--closed';

        return `
          <tr>
            <td class="td-mono">${escapeHtml(u.user_id)}</td>
            <td class="td-title">${escapeHtml(u.name)}</td>
            <td>${escapeHtml(u.email)}</td>
            <td>${escapeHtml(u.role)}</td>
            <td class="td-mono">${escapeHtml(assignedText)}</td>
            <td><span class="status-text ${statusCls}">${escapeHtml(u.account_status)}</span></td>
            <td class="td-right">
              <button type="button" class="icon-btn" data-user-edit="${escapeHtml(u.user_id)}">Edit</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function openUserModal(prefill = null) {
    if (currentUser?.role !== 'Super Admin') return;
    const isEdit = Boolean(prefill);
    const defaults = prefill || {
      name: '',
      email: '',
      role: 'Activity PIC',
      assigned_activities: [],
      account_status: 'Active',
    };

    const assignedSet = new Set(defaults.assigned_activities || []);
    const activityCheckboxes = activities
      .map(
        (a) => `
          <label class="choice-item">
            <input type="checkbox" name="user-assigned-act" value="${escapeHtml(a.activity_id)}" ${assignedSet.has(a.activity_id) ? 'checked' : ''} />
            <span><span class="td-mono">${escapeHtml(a.activity_id)}</span> — ${escapeHtml(a.title)}</span>
          </label>
        `,
      )
      .join('');

    openModal(
      isEdit ? `Edit Coordinator — ${prefill.user_id}` : 'Add Coordinator Account',
      `
        <form id="user-mgmt-form" class="form-grid" style="margin-top: 0;" novalidate>
          <div class="form-group">
            <label class="form-label" for="usr-name">Full Name <span class="req-mark">*</span></label>
            <input type="text" id="usr-name" class="input-field" value="${escapeHtml(defaults.name)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="usr-email">Email Address <span class="req-mark">*</span></label>
            <input type="email" id="usr-email" class="input-field" value="${escapeHtml(defaults.email)}" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="usr-role">Role</label>
            <select id="usr-role" class="select-field">
              <option value="Activity PIC" ${defaults.role === 'Activity PIC' ? 'selected' : ''}>Activity PIC</option>
              <option value="Super Admin" ${defaults.role === 'Super Admin' ? 'selected' : ''}>Super Admin</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="usr-status">Account Status</label>
            <select id="usr-status" class="select-field">
              <option value="Active" ${defaults.account_status === 'Active' ? 'selected' : ''}>Active</option>
              <option value="Suspended" ${defaults.account_status === 'Suspended' ? 'selected' : ''}>Suspended</option>
            </select>
          </div>
          <div class="form-group form-group--full">
            <label class="form-label" for="usr-password">
              ${isEdit ? 'New Password (leave blank to keep current)' : 'Password (min 8 characters)'}
              ${isEdit ? '' : '<span class="req-mark">*</span>'}
            </label>
            <input type="password" id="usr-password" class="input-field" placeholder="${isEdit ? 'Leave blank to keep existing password' : 'Create password (min 8 chars)'}" />
          </div>
          <div class="form-group form-group--full" id="usr-assigned-group" style="display: ${defaults.role === 'Super Admin' ? 'none' : 'flex'};">
            <label class="form-label">Assigned Activities (for Activity PIC)</label>
            <div class="choice-list" style="max-height: 180px; overflow-y: auto; padding: 8px; border: 1px solid var(--border-hairline); border-radius: var(--radius-sm);">
              ${activityCheckboxes || '<span style="color: var(--muted); font-size: 13px;">No activities created yet.</span>'}
            </div>
          </div>
        </form>
      `,
      `
        <button type="button" class="btn btn-secondary btn-sm" id="modal-cancel-usr">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="modal-save-usr">${isEdit ? 'Save Coordinator' : 'Create Account'}</button>
      `,
    );

    const roleSelect = document.getElementById('usr-role');
    const assignedGroup = document.getElementById('usr-assigned-group');
    roleSelect?.addEventListener('change', () => {
      if (assignedGroup) {
        assignedGroup.style.display = roleSelect.value === 'Super Admin' ? 'none' : 'flex';
      }
    });

    document.getElementById('modal-cancel-usr')?.addEventListener('click', closeModal);
    document.getElementById('modal-save-usr')?.addEventListener('click', async () => {
      const payload = {
        ...(isEdit ? { user_id: prefill.user_id } : {}),
        name: document.getElementById('usr-name')?.value.trim() || '',
        email: document.getElementById('usr-email')?.value.trim().toLowerCase() || '',
        role: roleSelect?.value || 'Activity PIC',
        account_status: document.getElementById('usr-status')?.value || 'Active',
        password: document.getElementById('usr-password')?.value || '',
        assigned_activities: [
          ...document.querySelectorAll('input[name="user-assigned-act"]:checked'),
        ].map((el) => el.value),
      };

      if (!isLiveBackendConfigured()) {
        showToast('Connect Google Sheets first to create and persist live coordinator accounts.');
        closeModal();
        return;
      }

      const saveBtn = document.getElementById('modal-save-usr');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
      }
      try {
        const res = await apiPost('saveUser', { user: payload });
        const savedUser = res.user;
        const idx = usersList.findIndex((u) => u.user_id === savedUser.user_id);
        if (idx !== -1) usersList[idx] = savedUser;
        else usersList.push(savedUser);
        closeModal();
        renderUsersView();
        showToast(`Saved coordinator account for ${savedUser.name}.`);
      } catch (err) {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? 'Save Coordinator' : 'Create Account';
        }
        showToast(err.message || 'Could not save coordinator account.');
      }
    });
  }

  document.getElementById('create-user-btn')?.addEventListener('click', () => openUserModal());
  usersTableBody?.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-user-edit]');
    if (!editBtn) return;
    const found = usersList.find((u) => u.user_id === editBtn.dataset.userEdit);
    if (found) openUserModal(found);
  });
}

document.addEventListener('DOMContentLoaded', initAdminPortal);
