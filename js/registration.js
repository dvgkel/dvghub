/* ==========================================================================
   Dhamma Volunteer Group — Dynamic Registration Form Renderer (Stage 1 Preview)
   Supports all 11 custom field types defined in the specification.
   ========================================================================== */

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDynamicFormFields(fields, prefix = 'reg') {
  const sorted = [...fields].sort((a, b) => a.display_order - b.display_order);

  return sorted
    .map((field) => {
      const safeLabel = escapeAttr(field.field_label);
      const safeId = escapeAttr(field.field_id);
      const inputId = `${prefix}-${safeId}`;
      const requiredAttr = field.required ? 'required' : '';
      const requiredStar = field.required ? '<span class="req-mark" aria-hidden="true">*</span>' : '';
      const isFullWidth = ['Long Text', 'Checkbox', 'Consent', 'File Upload'].includes(field.field_type);
      const groupClass = `form-group ${isFullWidth ? 'form-group--full' : ''}`;

      let controlHtml = '';

      switch (field.field_type) {
        case 'Short Text':
          controlHtml = `<input type="text" id="${inputId}" name="${safeId}" class="input-field" placeholder="Enter ${safeLabel.toLowerCase()}" ${requiredAttr} />`;
          break;
        case 'Email':
          controlHtml = `<input type="email" id="${inputId}" name="${safeId}" class="input-field" placeholder="name@example.org" ${requiredAttr} />`;
          break;
        case 'Phone':
          controlHtml = `<input type="tel" id="${inputId}" name="${safeId}" class="input-field" placeholder="+60 12-345 6789" ${requiredAttr} />`;
          break;
        case 'Number':
          controlHtml = `<input type="number" id="${inputId}" name="${safeId}" class="input-field" min="1" max="120" ${requiredAttr} />`;
          break;
        case 'Date':
          controlHtml = `<input type="date" id="${inputId}" name="${safeId}" class="input-field" ${requiredAttr} />`;
          break;
        case 'Long Text':
          controlHtml = `<textarea id="${inputId}" name="${safeId}" class="textarea-field" rows="3" placeholder="Optional notes or remarks..." ${requiredAttr}></textarea>`;
          break;
        case 'Dropdown':
          controlHtml = `
            <select id="${inputId}" name="${safeId}" class="select-field" ${requiredAttr}>
              <option value="">Select an option</option>
              ${(field.field_options || []).map((opt) => `<option value="${escapeAttr(opt)}">${escapeAttr(opt)}</option>`).join('')}
            </select>
          `;
          break;
        case 'Radio Button':
          controlHtml = `
            <div class="choice-list" role="radiogroup" aria-labelledby="${inputId}-label">
              ${(field.field_options || [])
                .map(
                  (opt, idx) => `
                  <label class="choice-item">
                    <input type="radio" name="${safeId}" value="${escapeAttr(opt)}" ${idx === 0 && field.required ? 'required' : ''} />
                    <span>${escapeAttr(opt)}</span>
                  </label>
                `,
                )
                .join('')}
            </div>
          `;
          break;
        case 'Checkbox':
          controlHtml = `
            <div class="choice-list" data-checkbox-group="${safeId}">
              ${(field.field_options || [])
                .map(
                  (opt) => `
                  <label class="choice-item">
                    <input type="checkbox" name="${safeId}" value="${escapeAttr(opt)}" />
                    <span>${escapeAttr(opt)}</span>
                  </label>
                `,
                )
                .join('')}
            </div>
          `;
          break;
        case 'File Upload':
          controlHtml = `<input type="file" id="${inputId}" name="${safeId}" class="input-field" style="padding: 8px;" ${requiredAttr} />`;
          break;
        case 'Consent':
          controlHtml = `
            <label class="choice-item" style="padding: 12px 14px; background: var(--bg-canvas); border: 1px solid var(--border-hairline); border-radius: var(--radius-sm);">
              <input type="checkbox" id="${inputId}" name="${safeId}" value="Agreed" ${requiredAttr} />
              <span>${safeLabel}${requiredStar}</span>
            </label>
          `;
          break;
        default:
          controlHtml = `<input type="text" id="${inputId}" name="${safeId}" class="input-field" ${requiredAttr} />`;
      }

      if (field.field_type === 'Consent') {
        return `
          <div class="${groupClass}" data-field-id="${safeId}" data-field-type="Consent" data-required="${field.required}">
            ${controlHtml}
            <span class="field-error">Please accept this declaration before submitting.</span>
          </div>
        `;
      }

      return `
        <div class="${groupClass}" data-field-id="${safeId}" data-field-type="${escapeAttr(field.field_type)}" data-required="${field.required}">
          <label class="form-label" id="${inputId}-label" for="${inputId}">${safeLabel}${requiredStar}</label>
          ${controlHtml}
          <span class="field-error">Please complete "${safeLabel}" with a valid entry.</span>
        </div>
      `;
    })
    .join('');
}

import { apiPost, isLiveBackendConfigured, readFileAsDataUrl } from './api.js';
import {
  evaluateRegistrationAvailability,
  formatReadableDate,
  generateNextRegistrationId,
  getActivities,
  getRegistrations,
  getTodayIsoDate,
  saveActivities,
  saveRegistrations,
  showToast,
} from './app.js';

export function attachRegistrationSubmitHandler(formEl, activity, fields, onRegisteredCallback) {
  if (!formEl) return;

  const alertBanner = document.getElementById('reg-submit-alert');

  function showAlert(msg) {
    if (!alertBanner) return;
    alertBanner.innerHTML = msg;
    alertBanner.style.display = 'block';
    alertBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function clearAlert() {
    if (!alertBanner) return;
    alertBanner.textContent = '';
    alertBanner.style.display = 'none';
  }

  formEl.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert();

    let isValid = true;
    let firstInvalidWrapper = null;
    let participantName = '';
    let participantEmail = '';
    let participantPhone = '';
    const participantData = {};
    const pendingFileFields = [];

    fields.forEach((field) => {
      const safeId = field.field_id;
      const wrapper = formEl.querySelector(`[data-field-id="${CSS.escape(safeId)}"]`);
      if (!wrapper) return;
      wrapper.classList.remove('has-error');

      let validField = true;
      if (field.field_type === 'Radio Button') {
        const checked = formEl.querySelector(`input[name="${CSS.escape(safeId)}"]:checked`);
        if (field.required && !checked) validField = false;
        participantData[field.field_label] = checked ? checked.value : '';
      } else if (field.field_type === 'Checkbox') {
        const checked = [...formEl.querySelectorAll(`input[name="${CSS.escape(safeId)}"]:checked`)];
        if (field.required && checked.length === 0) validField = false;
        participantData[field.field_label] = checked.map((el) => el.value);
      } else if (field.field_type === 'Consent') {
        const box = formEl.querySelector(`input[name="${CSS.escape(safeId)}"]`);
        if (field.required && (!box || !box.checked)) validField = false;
        participantData[field.field_label] = box && box.checked ? 'Agreed' : 'Not Agreed';
      } else if (field.field_type === 'File Upload') {
        const fileInput = formEl.querySelector(`input[name="${CSS.escape(safeId)}"]`);
        const file = fileInput?.files?.[0];
        if (field.required && !file) validField = false;
        participantData[field.field_label] = file ? file.name : '';
        if (file) {
          pendingFileFields.push({ fieldId: safeId, label: field.field_label, file });
        }
      } else {
        const input = formEl.querySelector(`[name="${CSS.escape(safeId)}"]`);
        const val = input ? input.value.trim() : '';
        if (field.required && !val) validField = false;
        if (val && field.field_type === 'Email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
          validField = false;
        }
        if (val && field.field_type === 'Phone' && val.replace(/\D/g, '').length < 7) {
          validField = false;
        }
        if (val && field.field_type === 'Number') {
          const num = Number(val);
          if (Number.isNaN(num) || num < 1 || num > 120) validField = false;
        }

        participantData[field.field_label] = val;

        const lowerLabel = field.field_label.toLowerCase();
        if (!participantName && lowerLabel.includes('name') && val) {
          participantName = val;
        }
        if (!participantEmail && (field.field_type === 'Email' || lowerLabel.includes('email')) && val) {
          participantEmail = val;
        }
        if (
          !participantPhone &&
          (field.field_type === 'Phone' || lowerLabel.includes('phone') || lowerLabel.includes('contact')) &&
          !lowerLabel.includes('emergency') &&
          val
        ) {
          participantPhone = val;
        }
      }

      if (!validField) {
        wrapper.classList.add('has-error');
        if (!firstInvalidWrapper) firstInvalidWrapper = wrapper;
        isValid = false;
      }
    });

    if (!isValid) {
      firstInvalidWrapper?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showAlert('Please review the highlighted fields before submitting your registration.');
      return;
    }

    let liveActivity = activity;
    let refNo = '';
    let isoToday = getTodayIsoDate();
    let finalName = participantName || 'Volunteer';
    let regStatus = 'Confirmed';
    let finalSummaryData = participantData;

    if (isLiveBackendConfigured()) {
      const submitBtn = formEl.querySelector('button[type="submit"]');
      const originalBtnText = submitBtn?.textContent || 'Submit Registration';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';
      }
      try {
        const uploadedFiles = {};
        for (const pf of pendingFileFields) {
          const encoded = await readFileAsDataUrl(pf.file);
          if (encoded) uploadedFiles[pf.fieldId] = encoded;
        }
        const res = await apiPost('submitRegistration', {
          activity_id: activity.activity_id,
          participant_data: participantData,
          uploaded_files: uploadedFiles,
        });
        liveActivity = res.activity || activity;
        refNo = res.registration.registration_id;
        isoToday = res.registration.registration_date;
        finalName = res.registration.participant_name || finalName;
        regStatus = res.registration.registration_status || 'Confirmed';
        finalSummaryData = res.registration.participant_data || participantData;
        if (typeof onRegisteredCallback === 'function' && res.activity) {
          onRegisteredCallback(res.activity);
        }
      } catch (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalBtnText;
        }
        showAlert(escapeAttr(err.message || 'Unable to submit registration. Please try again.'));
        return;
      }
    } else {
      // Local preview fallback (Stages 1-5)
      const allActivities = getActivities();
      liveActivity = allActivities.find((a) => a.activity_id === activity.activity_id) || activity;
      const availability = evaluateRegistrationAvailability(liveActivity);

      if (!availability.isOpen) {
        showAlert(`<strong>Registration Unavailable:</strong> ${escapeAttr(availability.reason)}`);
        return;
      }

      const registrations = getRegistrations();
      const normalizedEmail = participantEmail.trim().toLowerCase();
      if (normalizedEmail) {
        const duplicate = registrations.find(
          (r) =>
            r.activity_id === liveActivity.activity_id &&
            r.registration_status !== 'Cancelled' &&
            String(r.email || '').trim().toLowerCase() === normalizedEmail,
        );

        if (duplicate) {
          showAlert(
            `<strong>Duplicate Registration Detected:</strong> The email <strong>${escapeAttr(participantEmail)}</strong> is already registered for this activity under reference <span class="td-mono">${escapeAttr(duplicate.registration_id)}</span> (${escapeAttr(duplicate.registration_status)}).`,
          );
          return;
        }
      }

      refNo = generateNextRegistrationId(registrations);
      const newRecord = {
        registration_id: refNo,
        activity_id: liveActivity.activity_id,
        participant_name: finalName,
        email: participantEmail,
        phone: participantPhone || 'Not provided',
        registration_date: isoToday,
        registration_status: regStatus,
        participant_data: participantData,
      };

      registrations.unshift(newRecord);
      saveRegistrations(registrations);

      const actIdx = allActivities.findIndex((a) => a.activity_id === liveActivity.activity_id);
      if (actIdx !== -1) {
        allActivities[actIdx].registered_count = Number(allActivities[actIdx].registered_count || 0) + 1;
        if (allActivities[actIdx].registered_count >= allActivities[actIdx].capacity) {
          allActivities[actIdx].status = 'Fully Booked';
        }
        allActivities[actIdx].updated_at = new Date().toISOString();
        saveActivities(allActivities);
        if (typeof onRegisteredCallback === 'function') {
          onRegisteredCallback(allActivities[actIdx]);
        }
      }
    }

    const container = document.getElementById('registration-section-body');
    if (!container) return;

    const summaryRows = Object.entries(finalSummaryData)
      .filter(([, val]) => (Array.isArray(val) ? val.length > 0 : Boolean(val)))
      .slice(0, 6)
      .map(([label, val]) => {
        const display = Array.isArray(val) ? val.join(', ') : val;
        return `
          <div>
            <span class="info-label">${escapeAttr(label)}</span>
            <span class="info-val" style="font-size: 13.5px;">${escapeAttr(display)}</span>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="confirmation-panel" id="confirmation-slip">
        <span class="section-kicker" style="margin-bottom: 4px;">Registration Confirmed</span>
        <h3 style="margin: 0 0 8px; font-family: var(--font-display); font-size: 24px;">Thank you, ${escapeAttr(finalName)}</h3>
        <p style="margin: 0; font-size: 14.5px; color: var(--charcoal-soft);">
          Your registration for <strong>${escapeAttr(liveActivity.title)}</strong> has been recorded. Please keep your reference number below for event check-in.
        </p>

        <div class="confirmation-grid">
          <div>
            <span class="info-label">Participant Name</span>
            <span class="info-val">${escapeAttr(finalName)}</span>
          </div>
          <div>
            <span class="info-label">Registration Reference Number</span>
            <span class="info-val td-mono">${escapeAttr(refNo)}</span>
          </div>
          <div>
            <span class="info-label">Activity Title</span>
            <span class="info-val">${escapeAttr(liveActivity.title)}</span>
          </div>
          <div>
            <span class="info-label">Registration Date &amp; Status</span>
            <span class="info-val tabular-nums">${formatReadableDate(isoToday)} &middot; ${regStatus}</span>
          </div>
        </div>

        ${
          summaryRows
            ? `
              <div style="margin-bottom: 20px;">
                <span class="info-label" style="display: block; margin-bottom: 10px;">Submitted Details Summary</span>
                <div class="confirmation-grid" style="margin: 0;">${summaryRows}</div>
              </div>
            `
            : ''
        }

        <div style="display: flex; flex-wrap: wrap; gap: 10px;" class="no-print">
          <button type="button" class="btn btn-primary btn-sm" id="print-confirmation-btn">Print Confirmation Slip</button>
          <a href="/index.html" class="btn btn-secondary btn-sm">Back to DVG Activity Hub</a>
        </div>
      </div>
    `;

    showToast(`Registration confirmed (${refNo}).`);
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });

    document.getElementById('print-confirmation-btn')?.addEventListener('click', () => {
      window.print();
    });
  });
}

