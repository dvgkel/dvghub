/* ==========================================================================
   Kelantan Dhamma Volunteer Group — Share Form Link Modal
   Provides WhatsApp, Telegram, Email, Device Share, Full Invitation Copy,
   and Direct Link Copy with reliable fallbacks across desktop, mobile & iframes.
   ========================================================================== */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatReadable(isoDate) {
  if (!isoDate) return 'TBA';
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateSpan(startDate, endDate) {
  if (!endDate || endDate === startDate) return formatReadable(startDate);
  return `${formatReadable(startDate)} – ${formatReadable(endDate)}`;
}

function formatTimeSpan(start, end) {
  const fmt = (hhmm) => {
    if (!hhmm) return '';
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${mStr} ${suffix}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

function triggerToast(message) {
  const toast = document.getElementById('app-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(window.__dvgToastTimer);
  window.__dvgToastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2800);
}

export async function copyTextSafely(text, inputEl = null) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    if (inputEl) {
      inputEl.focus();
      inputEl.select();
      inputEl.setSelectionRange(0, text.length);
      if (document.execCommand('copy')) return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function buildActivityFormUrl(activityId) {
  return `${window.location.origin}/activity.html?id=${encodeURIComponent(activityId)}#register`;
}

export function openShareFormModal(activity) {
  if (!activity) return;

  const formUrl = buildActivityFormUrl(activity.activity_id);
  const dateText = formatDateSpan(activity.activity_date, activity.activity_end_date);
  const timeText = formatTimeSpan(activity.start_time, activity.end_time);

  const inviteText = [
    `*Kelantan Dhamma Volunteer Group*`,
    `Programme: ${activity.title}`,
    `Date: ${dateText} (${timeText})`,
    `Venue: ${activity.venue}`,
    '',
    `Register online here:`,
    formUrl,
  ].join('\n');

  const shortText = `${activity.title} (${dateText}) — Register with Kelantan Dhamma Volunteer Group:`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(inviteText)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(formUrl)}&text=${encodeURIComponent(shortText)}`;
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(`Volunteer Registration: ${activity.title}`)}&body=${encodeURIComponent(inviteText.replace(/\*/g, ''))}`;

  let modal = document.getElementById('dvg-share-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'dvg-share-modal';
    modal.className = 'share-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'share-modal-title');
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('is-open');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        modal.classList.remove('is-open');
      }
    });
  }

  const supportsNativeShare = typeof navigator.share === 'function';

  modal.innerHTML = `
    <div class="share-modal-dialog">
      <div class="share-modal-header">
        <h3 id="share-modal-title">Share Registration Form</h3>
        <button type="button" class="btn btn-ghost btn-sm" id="share-modal-close" aria-label="Close share dialog">Close</button>
      </div>

      <div class="share-modal-body">
        <div class="share-activity-summary">
          <strong>${escapeHtml(activity.title)}</strong>
          <span>${escapeHtml(dateText)} &middot; ${escapeHtml(timeText)}</span>
          <span>${escapeHtml(activity.venue)}</span>
        </div>

        <div>
          <span class="info-label" style="display: block; margin-bottom: 10px;">Share Directly To</span>
          <div class="share-channels-grid">
            <a href="${escapeHtml(whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="share-channel-btn share-channel-btn--whatsapp">
              <span>WhatsApp</span>
            </a>
            <a href="${escapeHtml(telegramUrl)}" target="_blank" rel="noopener noreferrer" class="share-channel-btn">
              <span>Telegram</span>
            </a>
            <a href="${escapeHtml(mailtoUrl)}" class="share-channel-btn">
              <span>Email</span>
            </a>
            ${
              supportsNativeShare
                ? `<button type="button" class="share-channel-btn" id="share-native-btn"><span>More Apps</span></button>`
                : ''
            }
          </div>
        </div>

        <div>
          <label class="info-label" for="share-modal-url-input" style="display: block; margin-bottom: 8px;">Direct Registration Form Link</label>
          <div class="share-url-row" style="margin-top: 0;">
            <input
              type="text"
              id="share-modal-url-input"
              class="input-field td-mono"
              value="${escapeHtml(formUrl)}"
              readonly
            />
            <button type="button" class="btn btn-primary btn-sm" id="share-copy-url-btn">Copy Link</button>
          </div>
        </div>

        <div class="share-invite-box">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px;">
            <span class="info-label">Ready-to-Send Group Invitation</span>
            <button type="button" class="btn btn-secondary btn-sm" id="share-copy-invite-btn">Copy Message</button>
          </div>
          <pre class="share-invite-preview" id="share-invite-preview">${escapeHtml(inviteText)}</pre>
        </div>
      </div>
    </div>
  `;

  modal.classList.add('is-open');

  document.getElementById('share-modal-close')?.addEventListener('click', () => {
    modal.classList.remove('is-open');
  });

  const urlInput = document.getElementById('share-modal-url-input');
  const copyUrlBtn = document.getElementById('share-copy-url-btn');
  const copyInviteBtn = document.getElementById('share-copy-invite-btn');
  const nativeBtn = document.getElementById('share-native-btn');

  urlInput?.addEventListener('focus', () => urlInput.select());

  copyUrlBtn?.addEventListener('click', async () => {
    const ok = await copyTextSafely(formUrl, urlInput);
    if (ok) {
      copyUrlBtn.textContent = 'Copied!';
      triggerToast('Registration form link copied.');
      window.setTimeout(() => {
        if (copyUrlBtn) copyUrlBtn.textContent = 'Copy Link';
      }, 2000);
    } else {
      urlInput?.select();
      triggerToast('Link selected — press Ctrl+C / Copy to copy.');
    }
  });

  copyInviteBtn?.addEventListener('click', async () => {
    const ok = await copyTextSafely(inviteText);
    if (ok) {
      copyInviteBtn.textContent = 'Copied!';
      triggerToast('Invitation message & link copied.');
      window.setTimeout(() => {
        if (copyInviteBtn) copyInviteBtn.textContent = 'Copy Message';
      }, 2000);
    } else {
      triggerToast('Please select and copy the message above.');
    }
  });

  nativeBtn?.addEventListener('click', async () => {
    try {
      await navigator.share({
        title: `${activity.title} — Kelantan Dhamma Volunteer Group`,
        text: shortText,
        url: formUrl,
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        const ok = await copyTextSafely(formUrl, urlInput);
        triggerToast(ok ? 'Copied link to clipboard instead.' : 'Use WhatsApp, Telegram, or Copy Link above.');
      }
    }
  });
}
