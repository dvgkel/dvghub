/* ==========================================================================
   Kelantan Dhamma Volunteer Group — Google Apps Script API Client (Stage 6)
   Handles Google Sheets Web App communication, endpoint configuration,
   in-memory auth session tokens, and safe URL sanitization.
   ========================================================================== */

/**
 * Optional permanent deployment URL.
 * Once you deploy backend/Code.gs as a Google Apps Script Web App,
 * paste the https://script.google.com/macros/s/.../exec URL below so all
 * public visitors automatically load live data from Google Sheets.
 */
export const DEPLOYED_GAS_URL = 'https://script.google.com/macros/s/AKfycbx4-pkDHgq6izwq6WAsSX-CSkz5QOH3DwrmXbA7apnEnX3DyMwlS32TVbbrd-YogJlG4A/exec';

const API_URL_STORAGE_KEY = 'dvg_gas_api_url_v1';
let inMemorySessionToken = null;

export function setSessionToken(token) {
  inMemorySessionToken = token ? String(token) : null;
}

export function getSessionToken() {
  return inMemorySessionToken;
}

export function clearSessionToken() {
  inMemorySessionToken = null;
}

export function validateAppsScriptUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { valid: true, normalized: '' };
  try {
    const parsed = new URL(trimmed);
    const allowedHosts = ['script.google.com', 'script.googleusercontent.com'];
    if (parsed.protocol !== 'https:' || !allowedHosts.includes(parsed.hostname)) {
      return {
        valid: false,
        error: 'URL must use https://script.google.com/... (Google Apps Script Web App URL).',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, error: 'Please enter a valid Google Apps Script Web App URL.' };
  }
}

export function getConfiguredApiUrl() {
  const deployed = String(DEPLOYED_GAS_URL || '').trim();
  if (deployed) {
    const check = validateAppsScriptUrl(deployed);
    if (check.valid && check.normalized) return check.normalized;
  }
  try {
    const stored = window.localStorage.getItem(API_URL_STORAGE_KEY) || '';
    const check = validateAppsScriptUrl(stored);
    if (check.valid && check.normalized) return check.normalized;
  } catch {
    // Ignore storage errors
  }
  return '';
}

export function saveConfiguredApiUrl(rawUrl) {
  const check = validateAppsScriptUrl(rawUrl);
  if (!check.valid) return check;
  try {
    if (check.normalized) {
      window.localStorage.setItem(API_URL_STORAGE_KEY, check.normalized);
    } else {
      window.localStorage.removeItem(API_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return check;
}

export function isLiveBackendConfigured() {
  return Boolean(getConfiguredApiUrl());
}

export function sanitizeSafeUrl(rawUrl, allowImageDataUrl = false) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  if (str.startsWith('/') && !str.startsWith('//')) {
    return str;
  }
  if (allowImageDataUrl && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(str)) {
    return str;
  }
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL rejected below
  }
  return '';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`Server responded with status ${res.status}.`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Unexpected response format from Google Apps Script. Ensure access is set to "Anyone".');
    }
    if (!json || json.ok === false) {
      throw new Error(json?.error || 'Request could not be completed.');
    }
    return json;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out while waiting for Google Sheets. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function apiGet(action, params = {}, overrideUrl = '') {
  const baseUrl = overrideUrl || getConfiguredApiUrl();
  if (!baseUrl) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }
  const url = new URL(baseUrl);
  url.searchParams.set('action', action);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) {
      url.searchParams.set(k, String(v));
    }
  });
  return fetchWithTimeout(url.toString(), { method: 'GET' });
}

export async function apiPost(action, payload = {}, overrideUrl = '') {
  const baseUrl = overrideUrl || getConfiguredApiUrl();
  if (!baseUrl) {
    throw new Error('Google Apps Script Web App URL is not configured.');
  }
  const body = {
    action,
    ...payload,
  };
  if (inMemorySessionToken && !body.token) {
    body.token = inMemorySessionToken;
  }
  // Use text/plain to send simple CORS POST requests accepted by Google Apps Script doPost
  return fetchWithTimeout(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(body),
  });
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error(`"${file.name}" exceeds the 5 MB file upload limit.`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.onload = () =>
      resolve({
        name: file.name,
        type: file.type,
        dataUrl: String(reader.result),
      });
    reader.readAsDataURL(file);
  });
}
