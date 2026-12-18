/* ==========================================================================
   Kelantan Dhamma Volunteer Group — Activity Details & Registration (Stage 4)
   ========================================================================== */

import { apiGet, isLiveBackendConfigured, sanitizeSafeUrl } from './api.js';
import {
  evaluateRegistrationAvailability,
  formatActivityDateRange,
  formatReadableDate,
  formatTimeRange,
  getActivities,
  getFormConfigs,
  getStatusClass,
  setupMobileNav,
  showToast,
} from './app.js';
import { attachRegistrationSubmitHandler, renderDynamicFormFields } from './registration.js';
import { buildActivityFormUrl, copyTextSafely, openShareFormModal } from './share.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildQrSvg(seedText) {
  const size = 9;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inCorner =
        (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      const bit = inCorner || ((hash >> ((r * size + c) % 24)) & 1) === 1;
      if (bit) {
        cells.push(`<rect x="${c * 6}" y="${r * 6}" width="5.2" height="5.2" rx="1" fill="#1F2924" />`);
      }
    }
  }
  return `<svg class="qr-svg" viewBox="0 0 ${size * 6} ${size * 6}" aria-label="Activity QR code">${cells.join('')}</svg>`;
}

async function initActivityDetailPage() {
  setupMobileNav();
  const root = document.getElementById('activity-detail-root');
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get('id');

  let activity = null;
  let fields = [];

  if (isLiveBackendConfigured()) {
    root.innerHTML = `<div class="empty-state"><p style="margin: 0;">Loading programme details and registration form...</p></div>`;
    try {
      let targetId = requestedId;
      if (!targetId) {
        const listRes = await apiGet('publicActivities');
        const list = Array.isArray(listRes.activities) ? listRes.activities : [];
        targetId = list[0]?.activity_id || '';
      }
      if (targetId) {
        const detailRes = await apiGet('activityDetail', { id: targetId });
        activity = detailRes.activity;
        fields = Array.isArray(detailRes.fields) ? detailRes.fields : [];
      }
    } catch (err) {
      root.innerHTML = `
        <div class="empty-state">
          <h3>Unable to load programme</h3>
          <p>${escapeHtml(err.message || 'Please check your link or try again later.')}</p>
          <a href="/index.html" class="btn btn-primary btn-sm">Back to DVG Activity Hub</a>
        </div>
      `;
      return;
    }
  } else {
    const allActivities = getActivities();
    const formConfigs = getFormConfigs();
    activity =
      allActivities.find((a) => a.activity_id === requestedId && a.visibility === 'Published') ||
      allActivities.find((a) => a.visibility === 'Published') ||
      allActivities[0];
    if (activity) {
      fields = formConfigs[activity.activity_id] || formConfigs['ACT-001'] || [];
    }
  }

  if (!activity) {
    root.innerHTML = `<div class="empty-state"><h3>No activity available</h3><p>Return to the DVG Activity Hub to browse open programmes.</p><a href="/index.html" class="btn btn-primary btn-sm">Back to DVG Activity Hub</a></div>`;
    return;
  }

  document.title = `${activity.title} — Kelantan Dhamma Volunteer Group`;
  const crumb = document.getElementById('breadcrumb-title');
  if (crumb) crumb.textContent = activity.title;

  const shareUrl = buildActivityFormUrl(activity.activity_id);
  const remaining = Math.max(0, Number(activity.capacity) - Number(activity.registered_count));
  const availability = evaluateRegistrationAvailability(activity);
  const isOpen = availability.isOpen;
  const safePoster = sanitizeSafeUrl(activity.poster, true);
  const safeMapsUrl = sanitizeSafeUrl(activity.maps_url, false);

  root.innerHTML = `
    <div class="activity-detail-layout">
      <div>
        <article class="activity-hero-card">
          <div class="activity-banner-img">
            <img
              src="${escapeHtml(safePoster)}"
              alt="${escapeHtml(activity.title)}"
              referrerpolicy="no-referrer"
              onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"
            />
            <div class="poster-fallback" style="display: none;">
              <span>${escapeHtml(activity.category)}</span>
              <strong>${escapeHtml(activity.title)}</strong>
            </div>
          </div>

          <div class="activity-detail-body">
            <div class="meta-line">
              <span>${escapeHtml(activity.category)}</span>
              <span class="meta-sep" aria-hidden="true">&middot;</span>
              <span class="td-mono">${escapeHtml(activity.activity_id)}</span>
              <span class="meta-sep" aria-hidden="true">&middot;</span>
              <span class="status-text ${getStatusClass(availability.effectiveStatus)}" id="detail-status-badge">${escapeHtml(availability.effectiveStatus)}</span>
            </div>

            <h1 class="activity-detail-title">${escapeHtml(activity.title)}</h1>

            <div class="activity-prose">
              <p>${escapeHtml(activity.description)}</p>
              ${
                activity.additional_info
                  ? `<p><strong>Additional Preparation Notes:</strong> ${escapeHtml(activity.additional_info)}</p>`
                  : ''
              }
            </div>
          </div>
        </article>

        <section class="registration-card" id="register" aria-labelledby="reg-heading">
          <span class="section-kicker">Volunteer Registration</span>
          <h2 class="section-title" id="reg-heading" style="font-size: 26px;">
            ${isOpen ? 'Register for This Activity' : 'Registration Unavailable'}
          </h2>
          <p class="section-subtitle" style="margin-top: 6px;">
            ${
              isOpen
                ? 'Complete the fields below to submit your registration for this programme.'
                : escapeHtml(availability.reason)
            }
          </p>

          <div id="registration-section-body">
            ${
              isOpen
                ? `
                  <div class="alert-banner" id="reg-submit-alert" role="alert" style="display: none;"></div>
                  <form id="public-registration-form" novalidate>
                    <div class="form-grid">
                      ${renderDynamicFormFields(fields, 'public')}
                    </div>
                    <div style="margin-top: 24px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center;">
                      <button type="submit" class="btn btn-primary">Submit Registration</button>
                      <span style="font-size: 13px; color: var(--muted);">Closes ${formatReadableDate(activity.registration_deadline)}</span>
                    </div>
                  </form>
                `
                : `
                  <div class="empty-state" style="margin-top: 20px;">
                    <h3>${escapeHtml(availability.effectiveStatus)}</h3>
                    <p>${escapeHtml(availability.reason)}</p>
                    <a href="/index.html" class="btn btn-secondary btn-sm">Back to DVG Activity Hub</a>
                  </div>
                `
            }
          </div>
        </section>
      </div>

      <aside class="info-panel" aria-label="Activity summary and coordinator details">
        <h2 style="margin: 0; font-family: var(--font-display); font-size: 20px;">Programme Details</h2>

        <ul class="info-list">
          <li>
            <span class="info-label">Date &amp; Time</span>
            <span class="info-val tabular-nums">${formatActivityDateRange(activity.activity_date, activity.activity_end_date)}<br/>${formatTimeRange(activity.start_time, activity.end_time)}</span>
          </li>
          <li>
            <span class="info-label">Venue</span>
            <span class="info-val">${escapeHtml(activity.venue)}</span>
            ${
              safeMapsUrl
                ? `<a href="${escapeHtml(safeMapsUrl)}" target="_blank" rel="noopener noreferrer" class="info-link">Open in Google Maps</a>`
                : ''
            }
          </li>
          <li>
            <span class="info-label">Organiser</span>
            <span class="info-val">${escapeHtml(activity.organiser)}</span>
          </li>
          <li>
            <span class="info-label">Programme PIC</span>
            <span class="info-val">${escapeHtml(activity.pic_name)}</span>
            <span style="font-size: 13px; color: var(--muted);">${escapeHtml(activity.pic_phone)} &middot; ${escapeHtml(activity.pic_email)}</span>
          </li>
          <li>
            <span class="info-label">Registration Closing Date</span>
            <span class="info-val tabular-nums">${formatReadableDate(activity.registration_deadline)}</span>
          </li>
          <li>
            <span class="info-label">Participant Capacity</span>
            <span class="info-val tabular-nums" id="detail-capacity-text">${activity.registered_count} / ${activity.capacity} registered (${remaining} spots left)</span>
          </li>
        </ul>

        ${
          isOpen
            ? `<a href="#register" class="btn btn-primary no-print" style="width: 100%;">Go to Registration Form</a>`
            : ''
        }

        <div class="share-box no-print">
          <span class="info-label">Share Registration Form</span>
          <div class="share-url-row">
            <input type="text" class="input-field td-mono" id="share-url-input" value="${escapeHtml(shareUrl)}" readonly aria-label="Shareable activity URL" />
            <button type="button" class="btn btn-secondary btn-sm" id="copy-share-url">Copy</button>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="open-share-modal-btn" style="width: 100%; margin-top: 10px;">
            Share Form Link (WhatsApp / Telegram / Invite)
          </button>

          <div class="qr-preview-box">
            ${buildQrSvg(shareUrl)}
            <div>
              <strong style="display: block; font-size: 13px;">Direct Form Reference</strong>
              <span style="font-size: 12px; color: var(--muted);">Share this registration link directly with volunteers.</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  `;

  document.getElementById('copy-share-url')?.addEventListener('click', async () => {
    const input = document.getElementById('share-url-input');
    const copyBtn = document.getElementById('copy-share-url');
    const ok = await copyTextSafely(shareUrl, input);
    if (ok) {
      if (copyBtn) copyBtn.textContent = 'Copied!';
      showToast('Registration form link copied.');
      window.setTimeout(() => {
        if (copyBtn) copyBtn.textContent = 'Copy';
      }, 2000);
    } else {
      input?.select();
      showToast('Link selected — press Ctrl+C to copy.');
    }
  });

  document.getElementById('open-share-modal-btn')?.addEventListener('click', () => {
    openShareFormModal(activity);
  });

  if (isOpen) {
    attachRegistrationSubmitHandler(
      document.getElementById('public-registration-form'),
      activity,
      fields,
      (updatedAct) => {
        const capText = document.getElementById('detail-capacity-text');
        const statusBadge = document.getElementById('detail-status-badge');
        const spotsLeft = Math.max(0, Number(updatedAct.capacity) - Number(updatedAct.registered_count));
        if (capText) {
          capText.textContent = `${updatedAct.registered_count} / ${updatedAct.capacity} registered (${spotsLeft} spots left)`;
        }
        if (statusBadge) {
          const nextAvail = evaluateRegistrationAvailability(updatedAct);
          statusBadge.textContent = nextAvail.effectiveStatus;
          statusBadge.className = `status-text ${getStatusClass(nextAvail.effectiveStatus)}`;
        }
      },
    );
  }
}

document.addEventListener('DOMContentLoaded', initActivityDetailPage);
