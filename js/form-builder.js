/* ==========================================================================
   Kelantan Dhamma Volunteer Group — Custom Registration Form Builder (Stage 3)
   ========================================================================== */

import {
  formatActivityDateRange,
  formatTimeRange,
  getActivities,
  getFormConfigs,
  saveFormConfigs,
  showToast,
} from './app.js';
import { renderDynamicFormFields } from './registration.js';

const FIELD_DEFINITIONS = [
  { type: 'Short Text', hint: 'e.g. Full Name' },
  { type: 'Email', hint: 'e.g. Email Address' },
  { type: 'Phone', hint: 'e.g. Contact Number' },
  { type: 'Number', hint: 'e.g. Age' },
  { type: 'Long Text', hint: 'e.g. Remarks / Dietary Notes' },
  { type: 'Dropdown', hint: 'Select one from list' },
  { type: 'Radio Button', hint: 'Single choice options' },
  { type: 'Checkbox', hint: 'Multiple choice tasks' },
  { type: 'Date', hint: 'e.g. Date of Birth' },
  { type: 'File Upload', hint: 'Supporting document' },
  { type: 'Consent', hint: 'Declaration agreement' },
];

const OPTION_FIELD_TYPES = new Set(['Dropdown', 'Radio Button', 'Checkbox']);

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDefaultTemplate(activityId) {
  const suffix = String(activityId || '001').replace(/\D/g, '') || '1';
  return [
    { field_id: `F-${suffix}1`, field_label: 'Full Name', field_type: 'Short Text', field_options: [], required: true, display_order: 1 },
    { field_id: `F-${suffix}2`, field_label: 'Contact Number', field_type: 'Phone', field_options: [], required: true, display_order: 2 },
    { field_id: `F-${suffix}3`, field_label: 'Email Address', field_type: 'Email', field_options: [], required: true, display_order: 3 },
    {
      field_id: `F-${suffix}4`,
      field_label: 'I agree to follow volunteer guidelines and consent to my information being used for programme coordination.',
      field_type: 'Consent',
      field_options: [],
      required: true,
      display_order: 4,
    },
  ];
}

export function initFormBuilder(openModalFn, closeModalFn, getScopedActivitiesFn = getActivities, options = {}) {
  const activitySelect = document.getElementById('builder-activity-select');
  const paletteEl = document.getElementById('builder-palette');
  const listEl = document.getElementById('builder-fields-list');
  const previewEl = document.getElementById('builder-live-preview');
  const countEl = document.getElementById('builder-field-count');
  const saveBtn = document.getElementById('save-form-config-btn');
  const resetBtn = document.getElementById('reset-form-template-btn');
  const previewFullBtn = document.getElementById('preview-full-form-btn');
  const unsavedNote = document.getElementById('builder-unsaved-note');
  const openPublicLink = document.getElementById('builder-open-public-link');

  if (!activitySelect || !paletteEl || !listEl || !previewEl) return;

  const loadConfigs = typeof options.getConfigsFn === 'function' ? options.getConfigsFn : getFormConfigs;
  let workingConfigs = loadConfigs();
  let hasUnsavedChanges = false;
  let dragIndex = null;

  function setUnsaved(flag) {
    hasUnsavedChanges = flag;
    if (unsavedNote) {
      unsavedNote.style.display = flag ? 'inline' : 'none';
    }
  }

  function syncActivityDropdown() {
    const activities = getScopedActivitiesFn();
    const currentVal = activitySelect.value;

    if (activities.length === 0) {
      activitySelect.innerHTML = '<option value="">No assigned activities</option>';
      return '';
    }

    activitySelect.innerHTML = activities
      .map((act) => `<option value="${escapeAttr(act.activity_id)}">${escapeAttr(act.activity_id)} — ${escapeAttr(act.title)}</option>`)
      .join('');

    activities.forEach((act) => {
      if (!workingConfigs[act.activity_id]) {
        workingConfigs[act.activity_id] = buildDefaultTemplate(act.activity_id);
      }
    });

    if (currentVal && activities.some((a) => a.activity_id === currentVal)) {
      activitySelect.value = currentVal;
    } else {
      activitySelect.value = activities[0].activity_id;
    }
    return activitySelect.value;
  }

  paletteEl.innerHTML = FIELD_DEFINITIONS.map(
    (def) => `
      <button type="button" class="palette-btn" data-add-type="${def.type}">
        <span class="palette-meta">
          <span>${def.type}</span>
          <span class="palette-hint">${def.hint}</span>
        </span>
        <span>+ Add</span>
      </button>
    `,
  ).join('');

  let selectedActivityId = syncActivityDropdown();

  function renderBuilder() {
    if (!selectedActivityId) {
      listEl.innerHTML = `<div class="empty-state"><h3>No activity selected</h3><p>Create or assign an activity first.</p></div>`;
      previewEl.innerHTML = '';
      if (openPublicLink) openPublicLink.style.display = 'none';
      return;
    }

    const currentAct = getScopedActivitiesFn().find((a) => a.activity_id === selectedActivityId);
    if (openPublicLink) {
      if (currentAct && currentAct.visibility === 'Published') {
        openPublicLink.href = `/activity.html?id=${encodeURIComponent(selectedActivityId)}#register`;
        openPublicLink.style.display = 'inline-flex';
      } else {
        openPublicLink.style.display = 'none';
      }
    }

    const fields = (workingConfigs[selectedActivityId] || []).sort(
      (a, b) => a.display_order - b.display_order,
    );

    if (countEl) countEl.textContent = `${fields.length} field${fields.length === 1 ? '' : 's'}`;

    if (fields.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <h3>No fields configured yet</h3>
          <p>Click any field type on the left to add it to this activity's registration form.</p>
        </div>
      `;
    } else {
      listEl.innerHTML = fields
        .map((field, index) => {
          const optNote =
            OPTION_FIELD_TYPES.has(field.field_type) && field.field_options?.length
              ? ` &middot; ${field.field_options.length} option${field.field_options.length === 1 ? '' : 's'}: ${escapeAttr(field.field_options.join(', '))}`
              : '';
          return `
            <div class="builder-field-row" draggable="true" data-field-index="${index}">
              <div class="builder-field-meta">
                <div class="builder-field-title">${index + 1}. ${escapeAttr(field.field_label)}</div>
                <div class="builder-field-sub">
                  ${escapeAttr(field.field_type)}${optNote}
                </div>
              </div>
              <div class="row-actions">
                <button
                  type="button"
                  class="req-toggle-btn ${field.required ? 'is-required' : ''}"
                  data-toggle-req="${index}"
                  title="Toggle required or optional"
                >${field.required ? 'Required' : 'Optional'}</button>
                <button type="button" class="icon-btn" data-move-up="${index}" ${index === 0 ? 'disabled' : ''}>Up</button>
                <button type="button" class="icon-btn" data-move-down="${index}" ${index === fields.length - 1 ? 'disabled' : ''}>Down</button>
                <button type="button" class="icon-btn" data-edit-field="${index}">Edit</button>
                <button type="button" class="icon-btn icon-btn--danger" data-delete-field="${index}">Remove</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    previewEl.innerHTML = `
      <form onsubmit="return false;" style="display: flex; flex-direction: column; gap: 14px;">
        ${fields.length ? renderDynamicFormFields(fields, 'preview') : '<p style="font-size: 13.5px; color: var(--muted); margin: 0;">Add fields on the left to preview the form.</p>'}
        ${fields.length ? '<button type="button" class="btn btn-primary btn-sm" style="align-self: flex-start;">Submit Registration</button>' : ''}
      </form>
    `;
  }

  function reorderField(fromIndex, toIndex) {
    const fields = workingConfigs[selectedActivityId];
    if (!fields || fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || toIndex >= fields.length) {
      return;
    }
    const [moved] = fields.splice(fromIndex, 1);
    fields.splice(toIndex, 0, moved);
    fields.forEach((f, i) => {
      f.display_order = i + 1;
    });
    setUnsaved(true);
    renderBuilder();
  }

  activitySelect.addEventListener('change', (e) => {
    selectedActivityId = e.target.value;
    setUnsaved(false);
    renderBuilder();
  });

  paletteEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add-type]');
    if (!btn || !selectedActivityId) return;
    const type = btn.dataset.addType;
    const fields = workingConfigs[selectedActivityId];
    const hasOptions = OPTION_FIELD_TYPES.has(type);

    const defaultLabels = {
      'Short Text': 'Full Name',
      Email: 'Email Address',
      Phone: 'Contact Number',
      Number: 'Age',
      'Long Text': 'Remarks or Dietary Notes',
      Dropdown: 'Select Option',
      'Radio Button': 'Choose One Option',
      Checkbox: 'Preferred Volunteer Tasks',
      Date: 'Date of Birth',
      'File Upload': 'Supporting Document',
      Consent: 'I agree to the volunteer participation terms and safety guidelines.',
    };

    fields.push({
      field_id: `F-${Date.now().toString().slice(-5)}`,
      field_label: defaultLabels[type] || `New ${type} Field`,
      field_type: type,
      field_options: hasOptions ? ['Option 1', 'Option 2', 'Option 3'] : [],
      required: type === 'Consent',
      display_order: fields.length + 1,
    });
    setUnsaved(true);
    renderBuilder();
    showToast(`Added "${type}" field.`);
  });

  // Drag-and-drop field reordering
  listEl.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.builder-field-row');
    if (!row) return;
    dragIndex = Number(row.dataset.fieldIndex);
    row.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  listEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    const row = e.target.closest('.builder-field-row');
    listEl.querySelectorAll('.builder-field-row').forEach((r) => r.classList.remove('is-drop-target'));
    if (row && Number(row.dataset.fieldIndex) !== dragIndex) {
      row.classList.add('is-drop-target');
    }
  });

  listEl.addEventListener('drop', (e) => {
    e.preventDefault();
    const row = e.target.closest('.builder-field-row');
    listEl.querySelectorAll('.builder-field-row').forEach((r) => r.classList.remove('is-drop-target', 'is-dragging'));
    if (!row || dragIndex === null) return;
    const targetIndex = Number(row.dataset.fieldIndex);
    reorderField(dragIndex, targetIndex);
    dragIndex = null;
  });

  listEl.addEventListener('dragend', () => {
    dragIndex = null;
    listEl.querySelectorAll('.builder-field-row').forEach((r) => r.classList.remove('is-drop-target', 'is-dragging'));
  });

  function openEditFieldModal(index) {
    const fields = workingConfigs[selectedActivityId];
    const field = fields[index];
    if (!field) return;

    let draftType = field.field_type;
    let draftOptions = field.field_options?.length ? [...field.field_options] : ['Option 1', 'Option 2'];

    const typeSelectOptions = FIELD_DEFINITIONS.map(
      (def) => `<option value="${def.type}" ${def.type === draftType ? 'selected' : ''}>${def.type}</option>`,
    ).join('');

    openModalFn(
      'Edit Registration Field',
      `
        <form id="edit-field-modal-form" style="display: flex; flex-direction: column; gap: 16px;" novalidate>
          <div class="form-group" id="edit-label-group">
            <label class="form-label" for="modal-field-label">Field Label <span class="req-mark">*</span></label>
            <input type="text" id="modal-field-label" class="input-field" value="${escapeAttr(field.field_label)}" required />
            <span class="field-error">Field label cannot be empty.</span>
          </div>

          <div class="form-group">
            <label class="form-label" for="modal-field-type">Field Type</label>
            <select id="modal-field-type" class="select-field">
              ${typeSelectOptions}
            </select>
          </div>

          <div class="form-group">
            <label class="choice-item">
              <input type="checkbox" id="modal-field-required" ${field.required ? 'checked' : ''} />
              <span>Required field (participants must complete this before submitting)</span>
            </label>
          </div>

          <div class="form-group" id="modal-options-section" style="display: ${OPTION_FIELD_TYPES.has(draftType) ? 'flex' : 'none'};">
            <label class="form-label">Choice Options <span class="req-mark">*</span></label>
            <div class="options-editor-list" id="modal-options-list"></div>
            <div class="option-add-row">
              <input type="text" id="modal-new-option-input" class="input-field" placeholder="Type a new option (e.g. Morning Shift)" />
              <button type="button" class="btn btn-secondary btn-sm" id="modal-add-option-btn">+ Add Option</button>
            </div>
            <span class="field-error" id="modal-options-error">Please keep at least one choice option.</span>
          </div>
        </form>
      `,
      `
        <button type="button" class="btn btn-secondary btn-sm" id="modal-cancel-btn">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="modal-save-field-btn">Apply Changes</button>
      `,
    );

    const typeSelect = document.getElementById('modal-field-type');
    const optionsSection = document.getElementById('modal-options-section');
    const optionsListEl = document.getElementById('modal-options-list');
    const newOptInput = document.getElementById('modal-new-option-input');
    const addOptBtn = document.getElementById('modal-add-option-btn');

    function renderOptionRows() {
      if (!optionsListEl) return;
      optionsListEl.innerHTML = draftOptions
        .map(
          (opt, idx) => `
            <div class="option-edit-row">
              <input type="text" class="input-field" data-opt-idx="${idx}" value="${escapeAttr(opt)}" aria-label="Option ${idx + 1}" />
              <button type="button" class="icon-btn icon-btn--danger" data-remove-opt="${idx}">Remove</button>
            </div>
          `,
        )
        .join('');
    }

    renderOptionRows();

    typeSelect?.addEventListener('change', () => {
      draftType = typeSelect.value;
      const needsOpts = OPTION_FIELD_TYPES.has(draftType);
      if (optionsSection) optionsSection.style.display = needsOpts ? 'flex' : 'none';
      if (needsOpts && draftOptions.length === 0) {
        draftOptions = ['Option 1', 'Option 2'];
        renderOptionRows();
      }
    });

    optionsListEl?.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-opt-idx]');
      if (!inp) return;
      draftOptions[Number(inp.dataset.optIdx)] = inp.value;
    });

    optionsListEl?.addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-opt]');
      if (!rem) return;
      draftOptions.splice(Number(rem.dataset.removeOpt), 1);
      renderOptionRows();
    });

    function addOptionFromInput() {
      const val = newOptInput?.value.trim();
      if (!val) return;
      draftOptions.push(val);
      if (newOptInput) newOptInput.value = '';
      renderOptionRows();
    }

    addOptBtn?.addEventListener('click', addOptionFromInput);
    newOptInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addOptionFromInput();
      }
    });

    document.getElementById('modal-cancel-btn')?.addEventListener('click', closeModalFn);
    document.getElementById('modal-save-field-btn')?.addEventListener('click', () => {
      const labelInput = document.getElementById('modal-field-label');
      const labelGroup = document.getElementById('edit-label-group');
      const newLabel = labelInput?.value.trim() || '';

      labelGroup?.classList.remove('has-error');
      optionsSection?.classList.remove('has-error');

      if (!newLabel) {
        labelGroup?.classList.add('has-error');
        return;
      }

      const needsOpts = OPTION_FIELD_TYPES.has(draftType);
      const cleanOptions = draftOptions.map((o) => o.trim()).filter(Boolean);
      if (needsOpts && cleanOptions.length === 0) {
        optionsSection?.classList.add('has-error');
        return;
      }

      field.field_label = newLabel;
      field.field_type = draftType;
      field.required = Boolean(document.getElementById('modal-field-required')?.checked);
      field.field_options = needsOpts ? cleanOptions : [];

      setUnsaved(true);
      closeModalFn();
      renderBuilder();
      showToast(`Updated field "${newLabel}".`);
    });
  }

  listEl.addEventListener('click', (e) => {
    const fields = workingConfigs[selectedActivityId];
    if (!fields) return;

    const reqBtn = e.target.closest('[data-toggle-req]');
    const upBtn = e.target.closest('[data-move-up]');
    const downBtn = e.target.closest('[data-move-down]');
    const delBtn = e.target.closest('[data-delete-field]');
    const editBtn = e.target.closest('[data-edit-field]');

    if (reqBtn) {
      const idx = Number(reqBtn.dataset.toggleReq);
      fields[idx].required = !fields[idx].required;
      setUnsaved(true);
      renderBuilder();
    } else if (upBtn) {
      const idx = Number(upBtn.dataset.moveUp);
      reorderField(idx, idx - 1);
    } else if (downBtn) {
      const idx = Number(downBtn.dataset.moveDown);
      reorderField(idx, idx + 1);
    } else if (delBtn) {
      const idx = Number(delBtn.dataset.deleteField);
      const removed = fields.splice(idx, 1)[0];
      fields.forEach((f, i) => {
        f.display_order = i + 1;
      });
      setUnsaved(true);
      renderBuilder();
      showToast(`Removed "${removed?.field_label || 'field'}".`);
    } else if (editBtn) {
      openEditFieldModal(Number(editBtn.dataset.editField));
    }
  });

  saveBtn?.addEventListener('click', async () => {
    if (!selectedActivityId) return;
    const fieldsToSave = (workingConfigs[selectedActivityId] || []).sort((a, b) => a.display_order - b.display_order);
    if (typeof options.saveConfigFn === 'function') {
      const origText = saveBtn.textContent;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        await options.saveConfigFn(selectedActivityId, fieldsToSave);
        setUnsaved(false);
        showToast(`Saved form configuration for ${selectedActivityId} to Google Sheets.`);
      } catch (err) {
        showToast(err.message || 'Could not save form configuration.');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = origText;
      }
      return;
    }
    saveFormConfigs(workingConfigs);
    setUnsaved(false);
    showToast(`Saved custom registration form for ${selectedActivityId}.`);
  });

  resetBtn?.addEventListener('click', () => {
    if (!selectedActivityId) return;
    openModalFn(
      'Reset to Default Template',
      `<p style="margin: 0; font-size: 14.5px;">Reset the registration form for <strong>${escapeAttr(selectedActivityId)}</strong> to the standard 4-field volunteer template (Full Name, Contact Number, Email Address, Consent)?</p>`,
      `
        <button type="button" class="btn btn-secondary btn-sm" id="modal-cancel-reset">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="modal-confirm-reset">Reset Fields</button>
      `,
    );
    document.getElementById('modal-cancel-reset')?.addEventListener('click', closeModalFn);
    document.getElementById('modal-confirm-reset')?.addEventListener('click', () => {
      workingConfigs[selectedActivityId] = buildDefaultTemplate(selectedActivityId);
      setUnsaved(true);
      closeModalFn();
      renderBuilder();
      showToast('Template reset. Click Save Form Configuration to publish changes.');
    });
  });

  previewFullBtn?.addEventListener('click', () => {
    if (!selectedActivityId) return;
    const act = getScopedActivitiesFn().find((a) => a.activity_id === selectedActivityId);
    const fields = (workingConfigs[selectedActivityId] || []).sort((a, b) => a.display_order - b.display_order);

    openModalFn(
      `Form Preview — ${act ? act.title : selectedActivityId}`,
      `
        <div style="display: flex; flex-direction: column; gap: 16px;">
          ${
            act
              ? `<div class="meta-line"><span>${escapeAttr(act.category)}</span><span class="meta-sep">&middot;</span><span class="tabular-nums">${formatActivityDateRange(act.activity_date, act.activity_end_date)} &middot; ${formatTimeRange(act.start_time, act.end_time)}</span></div>`
              : ''
          }
          <form onsubmit="return false;" class="form-grid" style="margin-top: 4px;">
            ${fields.length ? renderDynamicFormFields(fields, 'modal-preview') : '<p style="color: var(--muted);">No fields configured.</p>'}
          </form>
        </div>
      `,
      `
        <button type="button" class="btn btn-primary btn-sm" id="modal-close-preview">Close Preview</button>
      `,
      true,
    );
    document.getElementById('modal-close-preview')?.addEventListener('click', closeModalFn);
  });

  renderBuilder();

  return {
    refreshActivities() {
      workingConfigs = loadConfigs();
      selectedActivityId = syncActivityDropdown();
      setUnsaved(false);
      renderBuilder();
    },
    selectActivity(activityId) {
      workingConfigs = loadConfigs();
      syncActivityDropdown();
      if (workingConfigs[activityId] && [...activitySelect.options].some((o) => o.value === activityId)) {
        selectedActivityId = activityId;
        activitySelect.value = activityId;
        setUnsaved(false);
        renderBuilder();
      }
    },
  };
}
