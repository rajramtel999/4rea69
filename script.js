/* ================================================================
   AREA 69 - SPA ENGINE v3
   Routes · Auth · Member/Staff Cards · Dashboard · Components
================================================================ */

// Local dev API (disabled so the site always uses the Wispbyte bot API)
// const API_BASE = (
//   location.hostname === 'localhost' ||
//   location.hostname === '127.0.0.1' ||
//   location.protocol === 'file:'
// )
//   ? 'http://localhost:15212'
//   : 'https://area69.wisp.uno';

// Wispbyte web API — the area69.wisp.uno subdomain proxy forwards to port 15212.
const API_BASE = 'https://area69.wisp.uno';

const TOKEN_KEY = 'area69_token';

// -- HELPERS --------------------------------------------------

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function secureUrl(url) {
  const s = String(url || '');
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s;
  return '#';
}

function safeColor(color, fallback = '#2f7bff') {
  return /^#[0-9a-fA-F]{6}$/.test(String(color || '')) ? color : fallback;
}

function fmtDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function toDate(value) {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  // new Date(null) is the 1970 epoch in JS, so reject empty values explicitly.
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function fmtDateTime(value, opts = {}) {
  const d = toDate(value);
  if (!d) return '-';
  const o = Object.assign(
    { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' },
    opts
  );
  return d.toLocaleString(undefined, o);
}

function fmtTime(value) {
  const d = toDate(value);
  if (!d) return '-';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function fmtTimeRange(start, end) {
  const a = toDate(start);
  if (!a) return '-';
  const b = toDate(end);
  if (!b) return fmtDateTime(a);
  if (a.toDateString() === b.toDateString()) {
    return `${fmtDateTime(a)} – ${fmtTime(b)}`;
  }
  return `${fmtDateTime(a)} – ${fmtDateTime(b)}`;
}

// -- SEARCHABLE SELECTS ---------------------------------------
// Upgrades every native <select> into a type-to-search dropdown. The original
// select stays in the page (hidden) and in sync, so existing code can keep
// reading select.value and listening for its change event.

function searchSelectPlaceholder(select) {
  const id = select.id || '';
  if (id === 'ann-channel' || id === 'mod-clear-channel' || id === 'member-card-channel' || id === 'staff-card-channel') {
    return 'Search channels by name or ID...';
  }
  if (id === 'ann-ping') return 'Search roles...';
  return 'Search options...';
}

function searchSelectLabelFor(select) {
  if (!select.id) return '';
  let escaped = select.id;
  if (window.CSS && typeof window.CSS.escape === 'function') escaped = CSS.escape(select.id);
  const label = document.querySelector(`label[for="${escaped}"]`);
  return label ? label.textContent.replace(/\s+/g, ' ').trim() : '';
}

function refreshSearchSelect(wrap) {
  const select = wrap && wrap._nativeSelect;
  if (!select) return;
  const opt = select.options[select.selectedIndex] || null;
  const labelEl = wrap.querySelector('.owner-picker-label');
  const value = select.value;
  const label = opt ? ((opt.textContent || opt.label || '').trim() || value) : 'Select an option';
  if (labelEl) labelEl.textContent = label;
  wrap.classList.toggle('is-empty', !value || (opt && !opt.value));
}

function renderSearchSelectList(wrap, query) {
  const select = wrap && wrap._nativeSelect;
  if (!select) return;
  const list = wrap.querySelector('.owner-picker-list');
  if (!list) return;
  const selected = select.value;
  const q = String(query || '').trim().toLowerCase();
  const parts = [];
  let visible = 0;
  Array.from(select.options).forEach(opt => {
    const value = opt.value;
    const label = (opt.textContent || opt.label || '').trim() || value || '-';
    const hay = `${label} ${value}`.toLowerCase();
    const matches = !q || hay.includes(q);
    if (matches) visible += 1;
    parts.push(`<button type="button" class="owner-picker-option${value === selected ? ' is-selected' : ''}" data-option-value="${esc(value)}" role="option"${matches ? '' : ' hidden'}${opt.disabled ? ' disabled' : ''}>
      <span class="owner-picker-option-main"><span class="owner-picker-option-name">${esc(label)}</span></span>
    </button>`);
  });
  parts.push('<div class="owner-picker-no-results"' + (visible ? ' hidden' : '') + '>No matches found.</div>');
  list.innerHTML = parts.join('');
}

function setPickerHost(wrap, on) {
  const host = wrap && wrap.closest ? wrap.closest('.owner-config-section, .owner-card, .owner-config-toolbar, .mod-card') : null;
  if (host) host.classList.toggle('picker-open-host', !!on);
}

function closeSearchSelect(wrap) {
  if (!wrap) return;
  wrap.classList.remove('is-open');
  setPickerHost(wrap, false);
  const toggle = wrap.querySelector('.owner-picker-toggle');
  if (toggle) toggle.setAttribute('aria-expanded', 'false');
  const menu = wrap.querySelector('.owner-picker-menu');
  if (menu) menu.hidden = true;
}

function openSearchSelect(wrap) {
  if (!wrap) return;
  document.querySelectorAll('.search-select.is-open').forEach(other => {
    if (other !== wrap) closeSearchSelect(other);
  });
  wrap.classList.add('is-open');
  setPickerHost(wrap, true);
  const toggle = wrap.querySelector('.owner-picker-toggle');
  if (toggle) toggle.setAttribute('aria-expanded', 'true');
  const menu = wrap.querySelector('.owner-picker-menu');
  if (menu) menu.hidden = false;
  const search = wrap.querySelector('.owner-picker-search');
  renderSearchSelectList(wrap, search ? search.value : '');
  if (search) {
    search.value = '';
    search.focus();
  }
}

function enhanceSearchSelect(select) {
  if (!select || select.dataset.searchEnhanced === '1' || select.multiple) return;
  if (select.closest && select.closest('.search-select')) return;
  select.dataset.searchEnhanced = '1';
  const wrap = document.createElement('div');
  wrap.className = 'owner-picker search-select';
  wrap._nativeSelect = select;
  const ariaLabel = searchSelectLabelFor(select);
  wrap.innerHTML = `
    <button type="button" class="owner-picker-toggle" aria-haspopup="listbox" aria-expanded="false"${ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : ''}>
      <span class="owner-picker-label"></span>
      <i class="bi bi-chevron-down"></i>
    </button>
    <div class="owner-picker-menu" hidden>
      <div class="owner-picker-search-row">
        <i class="bi bi-search"></i>
        <input type="search" class="owner-picker-search" placeholder="${esc(searchSelectPlaceholder(select))}" autocomplete="off" spellcheck="false">
      </div>
      <div class="owner-picker-list" role="listbox"></div>
    </div>`;
  select.classList.add('search-select-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.insertAdjacentElement('afterend', wrap);
  refreshSearchSelect(wrap);

  wrap.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('.owner-picker-toggle');
    if (toggleBtn) {
      if (wrap.classList.contains('is-open')) closeSearchSelect(wrap);
      else openSearchSelect(wrap);
      return;
    }
    const option = e.target.closest('.owner-picker-option');
    if (option && !option.disabled) {
      const value = option.dataset.optionValue || '';
      closeSearchSelect(wrap);
      if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      refreshSearchSelect(wrap);
      const toggle = wrap.querySelector('.owner-picker-toggle');
      if (toggle) toggle.focus();
    }
  });
  wrap.addEventListener('input', (e) => {
    if (e.target.classList.contains('owner-picker-search')) renderSearchSelectList(wrap, e.target.value);
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrap.classList.contains('is-open')) {
      e.preventDefault();
      closeSearchSelect(wrap);
      const toggle = wrap.querySelector('.owner-picker-toggle');
      if (toggle) toggle.focus();
    } else if (e.key === 'ArrowDown' && e.target.classList.contains('owner-picker-search')) {
      const first = Array.from(wrap.querySelectorAll('.owner-picker-option')).find(opt => !opt.hidden && !opt.disabled);
      if (first) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  select.addEventListener('change', () => refreshSearchSelect(wrap));
}

function syncSearchSelect(select) {
  if (!select) return;
  const wrap = select.nextElementSibling;
  if (wrap && wrap.classList && wrap.classList.contains('search-select')) {
    refreshSearchSelect(wrap);
    renderSearchSelectList(wrap, '');
  }
}

function enhanceSearchSelects(root = document) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('select:not([data-search-enhanced])').forEach(enhanceSearchSelect);
}

let searchSelectObserver = null;
function initSearchSelects() {
  enhanceSearchSelects(document);
  if (searchSelectObserver || typeof MutationObserver === 'undefined' || !document.body) return;
  searchSelectObserver = new MutationObserver(mutations => {
    let shouldScan = false;
    for (const m of mutations) {
      if (!m.addedNodes || !m.addedNodes.length) continue;
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'SELECT' || (node.querySelector && node.querySelector('select:not([data-search-enhanced])'))) {
          shouldScan = true;
          break;
        }
      }
      if (shouldScan) break;
    }
    if (shouldScan) enhanceSearchSelects(document);
  });
  searchSelectObserver.observe(document.body, { childList: true, subtree: true });
}

document.addEventListener('click', (e) => {
  if (!e.target || !e.target.closest || e.target.closest('.search-select')) return;
  document.querySelectorAll('.search-select.is-open').forEach(closeSearchSelect);
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSearchSelects, { once: true });
} else {
  initSearchSelects();
}

// Human-readable countdown, e.g. "2d 4h", "3h 15m", "9m 30s", "42s".
function fmtCountdown(targetMs, opts = {}) {
  const target = Number(targetMs);
  if (!isFinite(target)) return '-';
  const past = opts.past || 'Ended';
  const prefix = opts.prefix || '';
  const diff = target - Date.now();
  if (diff <= 0) return past;
  const secs = Math.floor(diff / 1000);
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const rem = secs % 60;
  let text;
  if (days > 0) text = `${days}d ${hours}h`;
  else if (hours > 0) text = `${hours}h ${mins}m`;
  else if (mins >= 10) text = `${mins}m`;
  else if (mins > 0) text = `${mins}m ${rem}s`;
  else text = `${rem}s`;
  return prefix + text;
}

// Escapes Discord-flavoured markdown safely (HTML is always escaped first).
function fmtDiscordText(text) {
  if (text === null || text === undefined) return '';
  let s = esc(String(text));
  // Custom emoji <:name:id> / <a:name:id> -> :name:
  s = s.replace(/&lt;a?:([A-Za-z0-9_~]+):\d+&gt;/g, ':$1:');
  // Mentions
  s = s.replace(/&lt;@!?\d+&gt;/g, '@user');
  s = s.replace(/&lt;@&\d+&gt;/g, '@role');
  s = s.replace(/&lt;#\d+&gt;/g, '#channel');
  // Code blocks + inline code
  s = s.replace(/```(?:[a-z0-9_-]+\n)?([\s\S]*?)```/gi, '<pre class="msg-pre">$1</pre>');
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Bold / underline / strikethrough / italic
  s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<u>$1</u>');
  s = s.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
  // Blockquotes + line breaks
  s = s.replace(/^&gt; ?/gm, '');
  s = s.replace(/\n/g, '<br>');
  return s;
}

function userAvatarUrl(user) {
  return secureUrl((user && user.avatar) || '/logo-128.png');
}

function userDisplayName(user) {
  return String((user && user.name) || 'Unknown member');
}

function userSubline(user) {
  if (!user) return '';
  if (user.known === false) return 'Discord user';
  const parts = [];
  if (user.username) parts.push('@' + user.username);
  if (user.in_server === false) parts.push('former member');
  return parts.join(' · ');
}

function userPillHTML(user, opts = {}) {
  if (!user) return '';
  const cls = ['user-chip'];
  if (user.known === false) cls.push('is-unknown');
  if (opts.winner) cls.push('is-winner');
  return `<span class="${cls.join(' ')}">
    <img src="${esc(userAvatarUrl(user))}" alt="" class="user-chip-avatar" loading="lazy">
    <span class="user-chip-name">${esc(userDisplayName(user))}</span>
  </span>`;
}

function starsHTML(rating, opts = {}) {
  const r = Math.max(0, Math.min(5, Number(rating) || 0));
  const size = opts.size ? ` ${opts.size}` : '';
  let icons = '';
  for (let i = 1; i <= 5; i++) {
    let cls = 'bi-star';
    if (r >= i - 0.25) cls = 'bi-star-fill';
    else if (r >= i - 0.75) cls = 'bi-star-half';
    icons += `<i class="bi ${cls}"></i>`;
  }
  const label = opts.label || `${r} out of 5 stars`;
  return `<span class="stars${size}" role="img" aria-label="${esc(label)}">${icons}</span>`;
}

// -- PAGE TIMERS + STATE PANELS -------------------------------

const pageTimers = [];

function addPageTimer(fn, ms) {
  const id = setInterval(fn, ms);
  pageTimers.push(id);
  return id;
}

function removePageTimer(id) {
  if (!id) return;
  clearInterval(id);
  const idx = pageTimers.indexOf(id);
  if (idx !== -1) pageTimers.splice(idx, 1);
}

function clearPageTimers() {
  while (pageTimers.length) {
    clearInterval(pageTimers.pop());
  }
}

function loadingPanelHTML(text = 'Loading...') {
  return `<div class="card state-panel"><p class="loading-line"><i class="bi bi-arrow-repeat spin"></i> ${esc(text)}</p></div>`;
}

function errorPanelHTML(title, message, retryId = '') {
  return `<div class="card state-panel is-error">
    <div class="state-icon"><i class="bi bi-exclamation-triangle"></i></div>
    <h3>${esc(title)}</h3>
    <p>${esc(message || 'Please try again in a moment.')}</p>
    ${retryId ? `<div class="state-actions"><button type="button" class="btn btn-ghost btn-sm" id="${esc(retryId)}"><i class="bi bi-arrow-repeat"></i> Try Again</button></div>` : ''}
  </div>`;
}

// Updates every [data-countdown-to] element under root; calls onExpire once per element.
function tickCountdowns(root, onExpire) {
  if (!root) return;
  root.querySelectorAll('[data-countdown-to]').forEach(el => {
    const target = Number(el.dataset.countdownTo);
    if (!isFinite(target)) return;
    const text = fmtCountdown(target, { prefix: el.dataset.prefix || '', past: el.dataset.past || 'Ended' });
    if (el.textContent !== text) el.textContent = text;
    if (target <= Date.now() && el.dataset.expired !== '1') {
      el.dataset.expired = '1';
      if (typeof onExpire === 'function') onExpire(target);
    }
  });
}

function unitLabel(unit, value) {
  return Number(value) === 1 ? 'message' : 'messages';
}

// -- PUBLIC API SERVICE ---------------------------------------
const ApiService = {
  async fetchJson(path) {
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`);
    } catch (e) {
      throw new Error('Could not reach the server. Please check your connection and try again.');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { }
    if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
    return data;
  },
  async getStats() {
    try {
      const res = await fetch(`${API_BASE}/api/stats`);
      if (!res.ok) throw new Error('API down');
      return await res.json();
    } catch (e) {
      console.error('Failed to fetch stats:', e);
      return { members: '...', online: '...', boostLevel: '?' };
    }
  },
  async getStaff() {
    try {
      const res = await fetch(`${API_BASE}/api/staff`);
      if (!res.ok) throw new Error('API down');
      return await res.json();
    } catch (e) {
      console.error('Failed to fetch staff:', e);
      return []; // Return empty array if failed
    }
  },
  getScheduledEvents() { return this.fetchJson('/api/scheduled-events'); },
  getReviews() { return this.fetchJson('/api/reviews'); },
  getLeaderboards() { return this.fetchJson('/api/leaderboards'); },
  getGiveaways() { return this.fetchJson('/api/giveaways'); },
};

// -- AUTH -----------------------------------------------------

function loginUrl() {
  if (location.protocol === 'file:') return `${API_BASE}/api/auth/discord`;
  const returnTo = `${location.origin}/auth-callback`;
  return `${API_BASE}/api/auth/discord?return_to=${encodeURIComponent(returnTo)}`;
}

const Auth = {
  token: localStorage.getItem(TOKEN_KEY) || null,
  me: null,
  get user() {
    return this.me ? this.me.user : null;
  },
  clear() {
    this.token = null;
    this.me = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) { }
  },
  async refresh() {
    if (!this.token) {
      this.me = null;
      return null;
    }
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${this.token}` },
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) this.clear();
        this.me = null;
        return null;
      }
      this.me = await res.json();
      return this.me;
    } catch (e) {
      console.error('Auth refresh failed:', e);
      this.me = null;
      return null;
    }
  },
  async api(path, options = {}) {
    const headers = Object.assign({}, options.headers || {});
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const opts = Object.assign({}, options, { headers });
    if (opts.body !== undefined && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
      headers['Content-Type'] = 'application/json';
    } else if (opts.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, opts);
    } catch (e) {
      throw new Error('Network error - please check your connection and try again.');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { }
    if (!res.ok) {
      if (res.status === 401) {
        this.clear();
        renderNavbar();
      }
      throw new Error((data && data.error) || `Request failed (${res.status})`);
    }
    return data;
  },
  async logout() {
    try {
      if (this.token) {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.token}` },
        });
      }
    } catch (e) { }
    this.clear();
    Notifications.disconnectStream();
    renderNavbar();
    showNotification('Logged out.', 'info');
    navigateTo('/');
  },
};

// -- NOTIFICATION CENTER --------------------------------------

function fmtAgo(value) {
  const d = toDate(value);
  if (!d) return '';
  const sec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (sec < 45) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${Math.max(1, min)}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const Notifications = {
  unread: 0,
  pollTimer: null,
  eventSource: null,
  reconnectTimer: null,
  pageHandler: null,
  setBadge(count) {
    this.unread = Math.max(0, Number(count) || 0);
    document.querySelectorAll('[data-unread-badge]').forEach(el => {
      el.textContent = this.unread > 99 ? '99+' : String(this.unread);
      el.classList.toggle('show', this.unread > 0);
    });
    document.querySelectorAll('[data-notif-bell]').forEach(el => {
      el.classList.toggle('has-unread', this.unread > 0);
      el.setAttribute('aria-label', this.unread > 0 ? `Notifications (${this.unread} unread)` : 'Notifications');
    });
  },
  async refreshCount() {
    if (!Auth.user || !Auth.token) {
      this.setBadge(0);
      return 0;
    }
    try {
      const data = await Auth.api('/api/notifications/unread-count');
      this.setBadge(data.unread_count);
      return this.unread;
    } catch (e) {
      return this.unread;
    }
  },
  setPageHandler(handler) {
    this.pageHandler = handler;
  },
  connectStream(token) {
    this.disconnectStream();
    if (!token) return;
    const url = `${API_BASE}/api/notifications/stream?token=${encodeURIComponent(token)}`;
    const connect = () => {
      try {
        const es = new EventSource(url);
        this.eventSource = es;
        this.reconnectTimer = null;
        es.onopen = () => console.log('[Notifications] SSE stream connected');
        es.onerror = () => {
          console.warn('[Notifications] SSE stream error, reconnecting in 3s...');
          try { es.close(); } catch (e) { }
          this.eventSource = null;
          this.reconnectTimer = setTimeout(connect, 3000);
        };
        es.addEventListener('hello', e => {
          try {
            const data = JSON.parse(e.data || '{}');
            if (Number.isFinite(Number(data.unread_count))) this.setBadge(data.unread_count);
          } catch (err) { /* ignore malformed hello */ }
        });
        es.addEventListener('notification.added', e => {
          try {
            const ev = JSON.parse(e.data || '{}');
            const notif = ev.notification;
            if (!notif || !notif.id) return;
            this.setBadge(Math.max(0, this.unread + 1));
            if (this.pageHandler) this.pageHandler({ kind: 'added', notification: notif });
            if (document.visibilityState === 'visible' && document.hasFocus()) {
              showNotification(notif.title || 'New notification', notif.message || '', notif.url);
            }
          } catch (err) { console.warn('[Notifications] bad added event', err); }
        });
        es.addEventListener('notification.removed', e => {
          try {
            const ev = JSON.parse(e.data || '{}');
            this.setBadge(Math.max(0, this.unread - 1));
            if (this.pageHandler) this.pageHandler({ kind: 'removed', dedupe_key: ev.dedupe_key });
          } catch (err) { console.warn('[Notifications] bad removed event', err); }
        });
        es.addEventListener('notification.read', e => {
          try {
            const ev = JSON.parse(e.data || '{}');
            if (this.pageHandler) this.pageHandler({ kind: 'read', notification_id: ev.notification_id });
            this.refreshCount();
          } catch (err) { console.warn('[Notifications] bad read event', err); }
        });
        es.addEventListener('notification.read_all', e => {
          this.setBadge(0);
          if (this.pageHandler) this.pageHandler({ kind: 'read_all' });
        });
      } catch (err) {
        console.warn('[Notifications] Could not open SSE stream:', err);
        this.reconnectTimer = setTimeout(connect, 3000);
      }
    };
    connect();
  },
  disconnectStream() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.eventSource) {
      try { this.eventSource.close(); } catch (e) { }
      this.eventSource = null;
    }
  },
  startPolling() {
    this.stopPolling();
    this.refreshCount();
    this.pollTimer = setInterval(() => {
      if (document.hidden) return;
      this.refreshCount();
    }, 25000);
  },
  stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  },
};

// Reconnect SSE when the tab becomes visible again (catches dropped connections)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Auth.user && Auth.token && !Notifications.eventSource) {
    Notifications.connectStream(Auth.token);
  }
});

// -- ROUTER ---------------------------------------------------

const routes = {
  '/': renderHome,
  '/features': renderFeatures,
  '/staff': renderStaff,
  '/faq': renderFAQ,
  '/support': renderSupport,
  '/events': renderEvents,
  '/giveaways': renderGiveaways,
  '/leaderboards': renderLeaderboards,
  '/reviews': renderReviews,
  '/members': renderMembers,
  '/notifications': renderNotifications,
  '/dashboard': renderDashboard,
  '/owner': renderOwner,
  '/mod': renderMod,
  '/auth-callback': renderAuthCallback,
};

function resolveRoute(path) {
  if (routes[path]) return { render: routes[path], params: {} };
  let m = path.match(/^\/member\/(\d+)\/?$/);
  if (m) return { render: renderMemberProfile, params: { id: m[1] } };
  m = path.match(/^\/staff\/(\d+)\/?$/);
  if (m) return { render: renderStaffProfile, params: { id: m[1] } };
  return { render: renderNotFound, params: {} };
}

function currentPath() {
  let path = location.pathname;
  if (location.protocol === 'file:') {
    const hash = location.hash.replace(/^#/, '');
    path = hash ? '/' + hash.split('?')[0] : '/';
    if (path === '/home') path = '/';
  } else {
    if (path.endsWith('index.html')) path = '/';
    else if (path.length > 1) path = path.replace(/\/+$/, '') || '/';
  }
  return path;
}

function navigateTo(url) {
  if (location.protocol === 'file:') {
    const page = url === '/' ? 'home' : url.substring(1);
    location.hash = page;
  } else {
    history.pushState(null, null, url);
    router();
  }
}

let routerSeq = 0;
let authExchangePromise = null;
let lastRenderedPath = null;

function scrollToHashTarget(hash = location.hash) {
  const id = decodeURIComponent(String(hash || '').replace(/^#/, ''));
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;
  const nav = document.querySelector('.navbar');
  const offset = (nav ? nav.getBoundingClientRect().height : 72) + 18;
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
  window.scrollTo({ top, behavior: 'smooth' });
  return true;
}

// -- SEO / ROUTE META -----------------------------------------

const SITE_URL = 'https://4rea69.me';
const DEFAULT_TITLE = 'Area 69';
const DEFAULT_DESCRIPTION = 'Join Area 69 (Area69 / 4rea69), a chill Discord community for gaming, voice chats, events, giveaways and real conversations.';
const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const NOINDEX_ROBOTS = 'noindex, nofollow';

const ROUTE_META = {
  '/': {
    title: 'Area 69',
    description: DEFAULT_DESCRIPTION,
    index: true,
  },
  '/features': {
    title: 'Area 69',
    description: "See what's inside Area 69 Discord: member cards, live events, giveaways, leaderboards, reviews and a community that actually talks.",
    index: true,
  },
  '/staff': {
    title: 'Area 69',
    description: 'Meet the staff team behind Area 69 Discord. Say hi, view their profiles and see who keeps the community running and safe.',
    index: true,
  },
  '/faq': {
    title: 'Area 69',
    description: 'Answers to common questions about Area 69 Discord: how to join, is it free, what kind of community it is, staff applications and support.',
    index: true,
  },
  '/support': {
    title: 'Area 69',
    description: 'Support the Area 69 Discord community and help us keep growing, improving the server and creating a better place for everyone.',
    index: true,
  },
  '/events': {
    title: 'Area 69',
    description: 'See live, upcoming and past Area 69 Discord events. Join games, movie nights, voice hangs and community activities.',
    index: true,
  },
  '/giveaways': {
    title: 'Area 69',
    description: 'Check active and past Area 69 Discord giveaways. Win Nitro, roles and more just by being active in the community.',
    index: true,
  },
  '/leaderboards': {
    title: 'Area 69',
    description: 'See the top Area 69 Discord chatters on the daily, weekly, monthly and all-time leaderboards.',
    index: true,
  },
  '/reviews': {
    title: 'Area 69',
    description: 'Read honest reviews and ratings from members of Area 69 Discord, and see why people call it a great place to hang out.',
    index: true,
  },
  '/members': {
    title: 'Area 69',
    description: 'Browse Area 69 members and view their cards.',
    index: false,
  },
  '/notifications': {
    title: 'Area 69',
    description: 'View your Area 69 notifications.',
    index: false,
  },
  '/dashboard': {
    title: 'Area 69',
    description: 'Manage your Area 69 member card, intro and settings.',
    index: false,
  },
  '/owner': {
    title: 'Area 69',
    description: 'Area 69 owner controls.',
    index: false,
  },
  '/mod': {
    title: 'Area 69',
    description: 'Area 69 moderation tools.',
    index: false,
  },
  '/auth-callback': {
    title: 'Area 69',
    description: 'Logging in to Area 69 with Discord.',
    index: false,
  },
};

const NOT_FOUND_META = {
  title: 'Area 69',
  description: 'The page you were looking for does not exist. Return to Area 69.',
  index: false,
};

function setMetaByName(name, content) {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setMetaByProperty(prop, content) {
  let el = document.head.querySelector(`meta[property="${prop}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('property', prop);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function applyRouteMeta(path, opts = {}) {
  let meta;
  if (opts.notFound) meta = NOT_FOUND_META;
  else if (ROUTE_META[path]) meta = ROUTE_META[path];
  else if (/^\/staff\/\d+\/?$/.test(path)) {
    meta = {
      title: 'Area 69',
      description: "View an Area 69 Discord staff member's profile, roles and socials.",
      index: true,
    };
  } else if (/^\/member\/\d+\/?$/.test(path)) {
    meta = {
      title: 'Area 69',
      description: "View an Area 69 community member's profile and intro.",
      index: false,
    };
  } else {
    meta = ROUTE_META['/'];
  }

  const canonicalPath = path === '/' ? '/' : path.replace(/\/+$/, '');
  const url = SITE_URL + canonicalPath;

  document.title = meta.title;
  setMetaByName('description', meta.description);
  setMetaByName('robots', meta.index ? INDEX_ROBOTS : NOINDEX_ROBOTS);

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (meta.index) {
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', url);
  } else if (canonical) {
    canonical.remove();
  }

  setMetaByProperty('og:title', meta.title);
  setMetaByProperty('og:description', meta.description);
  setMetaByProperty('og:url', url);
  setMetaByProperty('og:type', 'website');
  setMetaByName('twitter:title', meta.title);
  setMetaByName('twitter:description', meta.description);
}

async function router() {
  let path = currentPath();
  // Stripping the #token hash can fire a duplicate hashchange while the login
  // token is still being exchanged - ignore it and let the first call finish.
  if (path === '/auth-callback' && authExchangePromise) return;
  clearPageTimers();

  // Handle Discord login redirect (/auth-callback#token=...)
  if (path === '/auth-callback') {
    const hashParams = new URLSearchParams(location.hash.slice(1));
    const token = hashParams.get('token');
    if (token) {
      authExchangePromise = (async () => {
        Auth.token = token;
        try { localStorage.setItem(TOKEN_KEY, token); } catch (e) { }
        history.replaceState(null, null, '/auth-callback');
        return Auth.refresh();
      })();
      let me = null;
      try { me = await authExchangePromise; } catch (e) { me = null; }
      authExchangePromise = null;
      renderNavbar();
      if (me) {
        history.replaceState(null, null, '/dashboard');
        path = '/dashboard';
        showNotification(`Welcome, ${me.user.name}!`, 'success');
      } else {
        Auth.clear();
        renderNavbar();
      }
    }
  }

  const seq = ++routerSeq;
  lastRenderedPath = path;
  const app = document.getElementById('app');
  const old = app.querySelector('.page.active');
  if (old) {
    old.style.opacity = '0';
    old.style.transform = 'translateY(-10px)';
    old.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    await new Promise(r => setTimeout(r, 250));
    // A newer navigation took over while we were fading out - let it render.
    if (seq !== routerSeq) return;
    app.innerHTML = '';
  } else {
    app.innerHTML = '';
  }

  const container = document.createElement('div');
  container.className = 'page active';
  app.appendChild(container);

  const { render, params } = resolveRoute(path);
  applyRouteMeta(path, { notFound: render === renderNotFound });
  await render(container, params);
  // Superseded by a newer navigation - don't touch the navbar/scroll for the new page.
  if (seq !== routerSeq) return;

  updateNavActive(path);
  window.scrollTo(0, 0);
  attachBtnListeners();
}

// -- SHELL COMPONENTS ----------------------------------------

const COMMUNITY_LINKS = [
  { href: '/events', label: 'Events', icon: 'bi-calendar-event', desc: 'Live and upcoming server events' },
  { href: '/giveaways', label: 'Giveaways', icon: 'bi-gift', desc: 'Active giveaways and past winners' },
  { href: '/leaderboards', label: 'Leaderboards', icon: 'bi-bar-chart-line', desc: 'Top chatters - daily, weekly, monthly and all-time' },
  { href: '/reviews', label: 'Reviews', icon: 'bi-star', desc: 'What members say about Area 69' },
];

const COMMUNITY_PATHS = ['/events', '/giveaways', '/leaderboards', '/reviews', '/members', '/mod'];

function closeNavDropdown() {
  const dd = document.getElementById('nav-community');
  const btn = document.getElementById('nav-community-toggle');
  if (dd) dd.classList.remove('open');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function closeMobileNav() {
  const mobile = document.getElementById('mobile-nav');
  const btn = document.getElementById('mobile-menu-btn');
  if (!mobile) return;
  mobile.classList.remove('open');
  mobile.setAttribute('aria-hidden', 'true');
  if (btn) {
    btn.innerHTML = '<i class="bi bi-list"></i>';
    btn.setAttribute('aria-expanded', 'false');
  }
  document.body.classList.remove('nav-open');
}

function renderNavbar() {
  const user = Auth.user;
  const communityLinks = [
    ...COMMUNITY_LINKS,
    ...(user ? [{ href: '/members', label: 'Members', icon: 'bi-people', desc: 'Browse member cards and intros' }] : []),
  ];
  const simpleLinks = [
    { href: '/', label: 'Home' },
    { href: '/staff', label: 'Staff' },
    { href: '/faq', label: 'FAQ' },
    { href: '/support', label: 'Support' },
  ];
  // Mobile menu lists every page directly (no dropdown on small screens).
  const mobileLinks = [
    { href: '/', label: 'Home' },
    ...communityLinks.map(l => ({ href: l.href, label: l.label })),
    { href: '/staff', label: 'Staff' },
    { href: '/faq', label: 'FAQ' },
    { href: '/support', label: 'Support' },
  ];
  if (user) mobileLinks.push({ href: '/notifications', label: 'Notifications', icon: 'bi-bell', badge: true });
  if (user && user.is_owner) mobileLinks.push({ href: '/owner', label: 'Owner Panel' });
  if (user && user.can_mod) mobileLinks.push({ href: '/mod', label: 'Mod Panel' });

  const desktopLinks = `
    <a href="/" class="nav-link" data-link>Home</a>
    <div class="nav-dropdown" id="nav-community">
      <button type="button" class="nav-link nav-dropdown-toggle" id="nav-community-toggle" aria-haspopup="true" aria-expanded="false">
        Community <i class="bi bi-chevron-down"></i>
      </button>
      <div class="nav-dropdown-menu" role="menu">
        ${communityLinks.map(l => `
          <a href="${l.href}" class="nav-dropdown-item" role="menuitem" data-link>
            <span class="nav-dropdown-icon"><i class="bi ${l.icon}"></i></span>
            <span class="nav-dropdown-text">
              <strong>${esc(l.label)}</strong>
              <small>${esc(l.desc)}</small>
            </span>
          </a>`).join('')}
      </div>
    </div>
    ${simpleLinks.filter(l => l.href !== '/').map(l => `<a href="${l.href}" class="nav-link" data-link>${l.label}</a>`).join('')}
    ${user && user.is_owner ? `<a href="/owner" class="nav-link nav-link-owner" data-link><i class="bi bi-shield-lock"></i> Owner</a>` : ''}
    ${user && user.can_mod ? `<a href="/mod" class="nav-link nav-link-owner" data-link><i class="bi bi-shield-lock"></i> Mod</a>` : ''}
  `;
  const mobileLinksHTML = mobileLinks
    .map(l => `<a href="${l.href}" class="nav-link" data-link>${l.icon ? `<i class="bi ${l.icon}"></i> ` : ''}${esc(l.label)}${l.badge ? ' <span class="nav-bell-badge" data-unread-badge></span>' : ''}</a>`)
    .join('');

  const bellDesktop = user
    ? `<a href="/notifications" class="nav-bell" id="nav-bell" data-link data-notif-bell aria-label="Notifications" title="Notifications">
         <i class="bi bi-bell"></i>
         <span class="nav-bell-badge" data-unread-badge></span>
       </a>`
    : '';

  const authDesktop = user
    ? `<a href="/dashboard" class="nav-user" data-link title="My Card">
         <img src="${esc(secureUrl(user.avatar || '/logo-128.png'))}" alt="" class="nav-user-avatar">
         <span class="nav-user-name">${esc(user.name)}</span>
       </a>`
    : `<a href="${esc(loginUrl())}" class="nav-login"><i class="bi bi-discord"></i> Login</a>`;

  const mobileAuth = user
    ? `<a href="/dashboard" class="nav-link" data-link>My Card</a>
       <button type="button" class="nav-link mobile-logout-btn" id="mobile-logout-btn">Logout</button>`
    : `<a href="${esc(loginUrl())}" class="mobile-cta mobile-login"><i class="bi bi-discord"></i> Login with Discord</a>`;

  document.getElementById('navbar-container').innerHTML = `
    <nav class="navbar">
      <a href="/" class="nav-brand" data-link>
        <img src="/logo-128.png" alt="Area 69" class="nav-brand-logo">
        <span>Area 69</span>
      </a>
      <div class="nav-links">
        ${desktopLinks}
      </div>
      <div class="nav-actions">
        ${bellDesktop}
        ${authDesktop}
        <a href="https://discord.gg/E4GCWzWthx" target="_blank" rel="noreferrer" class="nav-cta">
          <i class="bi bi-discord"></i> Join Discord
        </a>
      </div>
      <button class="hamburger" id="mobile-menu-btn" aria-label="Toggle menu" aria-controls="mobile-nav" aria-expanded="false">
        <i class="bi bi-list"></i>
      </button>
    </nav>
    <div class="mobile-nav-overlay" id="mobile-nav" aria-hidden="true">
      <div class="mobile-nav-links">
        ${mobileLinksHTML}
      </div>
      <div class="mobile-nav-auth">
        ${mobileAuth}
        <a href="https://discord.gg/E4GCWzWthx" target="_blank" rel="noreferrer" class="mobile-cta">
          <i class="bi bi-discord"></i> Join Discord
        </a>
      </div>
    </div>
  `;

  const btn = document.getElementById('mobile-menu-btn');
  const mobile = document.getElementById('mobile-nav');

  btn.addEventListener('click', () => {
    const willOpen = !mobile.classList.contains('open');
    mobile.classList.toggle('open', willOpen);
    mobile.setAttribute('aria-hidden', willOpen ? 'false' : 'true');
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    btn.innerHTML = willOpen ? '<i class="bi bi-x-lg"></i>' : '<i class="bi bi-list"></i>';
    document.body.classList.toggle('nav-open', willOpen);
    if (willOpen) closeNavDropdown();
  });

  mobile.querySelectorAll('[data-link]').forEach(link => {
    link.addEventListener('click', () => {
      closeMobileNav();
      closeNavDropdown();
    });
  });

  mobile.addEventListener('click', (e) => {
    if (e.target === mobile) closeMobileNav();
  });

  const mobileLogout = document.getElementById('mobile-logout-btn');
  if (mobileLogout) {
    mobileLogout.addEventListener('click', () => {
      closeMobileNav();
      Auth.logout();
    });
  }

  // Community dropdown (click/tap toggle; also opens on hover via CSS)
  const dd = document.getElementById('nav-community');
  const ddBtn = document.getElementById('nav-community-toggle');
  if (dd && ddBtn) {
    ddBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = dd.classList.toggle('open');
      ddBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    dd.querySelectorAll('.nav-dropdown-item').forEach(item => {
      item.addEventListener('click', () => closeNavDropdown());
    });
    dd.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeNavDropdown();
        ddBtn.focus();
      }
    });
  }

  if (user) {
    Notifications.startPolling();
    Notifications.connectStream(Auth.token);
  } else {
    Notifications.stopPolling();
    Notifications.disconnectStream();
    Notifications.setBadge(0);
  }
}

function updateNavActive(path) {
  closeNavDropdown();
  document.querySelectorAll('.nav-link').forEach(link => {
    const href = link.getAttribute('href');
    if (!href) return;
    let active = href === path;
    if (href === '/staff' && path.startsWith('/staff/')) active = true;
    if (href === '/members' && path.startsWith('/member/')) active = true;
    link.classList.toggle('active', active);
  });

  const ddBtn = document.getElementById('nav-community-toggle');
  if (ddBtn) {
    const inCommunity = COMMUNITY_PATHS.includes(path) || path.startsWith('/member/');
    ddBtn.classList.toggle('active', inCommunity);
  }
  const bell = document.getElementById('nav-bell');
  if (bell) bell.classList.toggle('active', path === '/notifications');
  document.querySelectorAll('.nav-dropdown-item').forEach(item => {
    const href = item.getAttribute('href');
    const active = !!href && (href === path || (href === '/members' && path.startsWith('/member/')));
    item.classList.toggle('active', active);
  });
}

function renderFooter() {
  document.getElementById('footer-container').innerHTML = `
    <footer class="footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <img src="/logo-128.png" alt="" class="footer-logo" loading="lazy">
          <div>
            <strong>Area 69</strong>
            <span>No filters. No limits. Just vibes.</span>
          </div>
        </div>
        <nav class="footer-links" aria-label="Footer navigation">
          <a href="/events" data-link>Events</a>
          <a href="/giveaways" data-link>Giveaways</a>
          <a href="/leaderboards" data-link>Leaderboards</a>
          <a href="/reviews" data-link>Reviews</a>
          <a href="/staff" data-link>Staff</a>
          <a href="/faq" data-link>FAQ</a>
          <a href="/support" data-link>Support</a>
        </nav>
      </div>
      <div class="footer-bottom">
        <span>Thank You For Visiting Us</span>
        <span class="footer-sep" aria-hidden="true"></span>
        <span>Built for the Area 69 community</span>
      </div>
    </footer>
  `;
}

function showNotification(message, type = 'info', url) {
  const container = document.getElementById('notification-container');
  if (!container) return;
  const notif = document.createElement('div');
  notif.className = 'notification' + (type === 'error' ? ' notification-error' : type === 'success' ? ' notification-success' : '');
  const icon = type === 'error' ? 'bi-exclamation-triangle' : type === 'success' ? 'bi-check-circle' : 'bi-broadcast';
  notif.innerHTML = `<i class="bi ${icon} notification-icon"></i><span>${esc(message)}</span>`;
  if (url) {
    notif.style.cursor = 'pointer';
    notif.title = 'Click to open';
    notif.addEventListener('click', () => {
      const s = String(url || '');
      if (/^https?:\/\//i.test(s)) {
        window.open(s, '_blank');
      } else if (s.startsWith('/') && !s.startsWith('//')) {
        navigateTo(s);
      }
    });
  }
  container.appendChild(notif);
  setTimeout(() => notif.classList.add('show'), 80);
  setTimeout(() => {
    notif.classList.remove('show');
    setTimeout(() => notif.remove(), 420);
  }, 5500);
}

// -- CUSTOM CONFIRM DIALOG (replaces browser confirm) -----------------------

function showConfirm(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-card">
        <div class="confirm-message">${esc(message)}</div>
        <div class="confirm-actions">
          <button type="button" class="btn btn-ghost btn-sm confirm-cancel">Cancel</button>
          <button type="button" class="btn btn-danger btn-sm confirm-confirm">Delete</button>
        </div>
      </div>
    `;
    const cancel = overlay.querySelector('.confirm-cancel');
    const confirm = overlay.querySelector('.confirm-confirm');
    const cleanup = () => {
      overlay.classList.add('confirm-fade');
      setTimeout(() => overlay.remove(), 200);
    };
    cancel.addEventListener('click', () => { cleanup(); resolve(false); });
    confirm.addEventListener('click', () => { cleanup(); resolve(true); });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) { cleanup(); resolve(false); }
    });
    document.body.appendChild(overlay);
    // Trigger animation
    requestAnimationFrame(() => overlay.classList.add('confirm-show'));
  });
}

// -- CARDS & PROFILE COMPONENTS ------------------------------

const SOCIALS = {
  youtube: { label: 'YouTube', icon: 'bi-youtube' },
  twitch: { label: 'Twitch', icon: 'bi-twitch' },
  x: { label: 'X', icon: 'bi-twitter-x' },
  instagram: { label: 'Instagram', icon: 'bi-instagram' },
  tiktok: { label: 'TikTok', icon: 'bi-tiktok' },
  github: { label: 'GitHub', icon: 'bi-github' },
  steam: { label: 'Steam', icon: 'bi-steam' },
  website: { label: 'Website', icon: 'bi-globe2' },
};

const INTRO_FIELDS = [
  { key: 'name', label: 'Name', icon: 'bi-person', max: 40, placeholder: 'What should we call you?' },
  { key: 'age', label: 'Age', icon: 'bi-cake2', max: 3, placeholder: '13–99 (optional)', type: 'number' },
  { key: 'pronouns', label: 'Pronouns', icon: 'bi-gender-ambiguous', max: 30, placeholder: 'he/him, she/her, they/them...' },
  { key: 'location', label: 'Location', icon: 'bi-geo-alt', max: 50, placeholder: 'Country / city' },
  { key: 'interests', label: 'Interests', icon: 'bi-stars', max: 150, placeholder: 'Games, music, coding, memes...', wide: true, textarea: true },
  { key: 'favorite_game', label: 'Favorite Game', icon: 'bi-controller', max: 60, placeholder: 'Valorant, Minecraft...' },
  { key: 'favorite_song', label: 'Favorite Song / Artist', icon: 'bi-music-note-beamed', max: 80, placeholder: 'Artist - Song' },
  { key: 'favorite_food', label: 'Favorite Food', icon: 'bi-egg-fried', max: 50, placeholder: 'Momo, pizza...' },
];

// Discord-accurate status SVGs
function statusSVG(status) {
  const s = {
    online: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#23a559"/></svg>`,
    idle: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#f0b232"/><circle cx="10" cy="5" r="5" fill="#111318"/></svg>`,
    dnd: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#f23f43"/><rect x="3" y="6.5" width="10" height="3" rx="1.5" fill="#111318"/></svg>`,
    offline: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#80848e"/><circle cx="8" cy="8" r="4" fill="#111318"/></svg>`,
  };
  return s[status] || s.offline;
}

function roleBadgeHTML(role, extraClass = '') {
  if (!role || !role.name) return '';
  const c = safeColor(role.color);
  return `<span class="role-badge ${extraClass}" style="background:${c}18; color:${c}; border:1px solid ${c}40;">${esc(role.name)}</span>`;
}

// Auto-format social handle to full URL when user leaves the field blank of URL format
function formatSocialUrl(key, value) {
  const v = value.trim();
  if (!v) return v;
  // If it already looks like a URL, leave as-is
  if (/^https?:\/\//i.test(v)) return v;
  const patterns = {
    youtube: 'https://youtube.com/@{handle}',
    twitch: 'https://twitch.tv/{handle}',
    x: 'https://x.com/{handle}',
    instagram: 'https://instagram.com/{handle}',
    tiktok: 'https://tiktok.com/@{handle}',
    github: 'https://github.com/{handle}',
    steam: 'https://steamcommunity.com/id/{handle}',
    website: 'https://{handle}.com'
  };
  const pattern = patterns[key];
  if (pattern) return pattern.replace('{handle}', v);
  return v;
}

function renderSocialsHTML(socials) {
  if (!socials) return '';
  const items = Object.entries(socials).filter(([key, url]) => key in SOCIALS && url);
  if (!items.length) return '';
  return `<div class="social-links">${items.map(([key, url]) => {
    const meta = SOCIALS[key];
    return `<a class="social-link" href="${esc(secureUrl(url))}" target="_blank" rel="noopener noreferrer"><i class="bi ${meta.icon}"></i><span>${esc(meta.label)}</span></a>`;
  }).join('')}</div>`;
}

function renderIntroHTML(intro, emptyText = 'No intro added yet.') {
  const data = intro || {};
  const rows = INTRO_FIELDS.filter(f => String(data[f.key] ?? '').trim() !== '');
  if (!rows.length) return `<p class="card-empty">${esc(emptyText)}</p>`;
  return `<div class="intro-grid">${rows.map(f => `
    <div class="intro-item${f.wide ? ' wide' : ''}">
      <span class="intro-label"><i class="bi ${f.icon}"></i> ${esc(f.label)}</span>
      <span class="intro-value">${esc(data[f.key])}</span>
    </div>`).join('')}</div>`;
}

function renderCardHTML(payload, opts = {}) {
  if (!payload || !payload.card) return '';
  const card = payload.card || {};
  const stats = payload.stats || {};
  const variant = opts.variant === 'staff' ? 'staff' : 'member';
  const isSelf = !!opts.isSelf;

  const roles = variant === 'staff'
    ? ((card.staff_roles && card.staff_roles.length) ? card.staff_roles : [card.top_role].filter(Boolean))
    : [];

  const counting = stats.counting || {};
  const weeklyMsgs = Number(stats.messages_weekly || 0);
  const statTiles = [
    { label: 'Joined Server', value: fmtDate(card.joined_at), sub: '' },
    { label: 'On Discord Since', value: fmtDate(card.created_at), sub: '' },
    {
      label: 'Weekly Rank',
      value: stats.rank_weekly ? `#${stats.rank_weekly}` : '-',
      sub: weeklyMsgs ? `${weeklyMsgs} msgs this week` : 'No messages yet',
    },
    { label: 'Counting', value: String(counting.successful_counts || 0), sub: 'correct counts' },
    { label: 'Giveaways Won', value: String(stats.giveaways_won || 0), sub: 'winners so far' },
  ];
  if (card.timezone) {
    const parts = String(card.timezone).split('/');
    statTiles.push({
      label: 'Timezone',
      value: parts[parts.length - 1].replace(/_/g, ' '),
      sub: String(card.timezone).replace(/_/g, ' '),
    });
  }

  const introBlock = payload.intro_hidden
    ? `<p class="card-empty">This member keeps their intro private.</p>`
    : renderIntroHTML(payload.intro, 'No intro added yet.');

  const staff = payload.staff_profile || {};
  const staffHtml = variant === 'staff' ? `
    <div class="profile-section">
      <div class="profile-section-title"><i class="bi bi-person-lines-fill"></i> About</div>
      ${staff.bio ? `<p class="profile-bio-text">${esc(staff.bio)}</p>` : `<p class="card-empty">No bio added yet.</p>`}
    </div>
    <div class="profile-section">
      <div class="profile-section-title"><i class="bi bi-link-45deg"></i> Socials</div>
      ${renderSocialsHTML(staff.socials) || `<p class="card-empty">No social links added yet.</p>`}
    </div>` : '';

  const hiddenSelfNote = (isSelf && payload.visible === false)
    ? `<p class="private-note"><i class="bi bi-eye-slash"></i> Your profile is hidden from other members.</p>`
    : '';

  return `
    <article class="profile-card variant-${variant}">
        <div class="profile-card-head">
        <div class="profile-avatar-wrap">
          <img src="${esc(secureUrl(card.avatar || '/logo-128.png'))}" alt="${esc(card.name || 'Avatar')}" class="profile-avatar" loading="lazy">
          ${card.avatar_decoration ? `<img src="${esc(secureUrl(card.avatar_decoration))}" class="profile-avatar-decoration" alt="" loading="lazy">` : ''}
          <span class="staff-status-svg" title="${esc(card.status || 'offline')}">${statusSVG(card.status)}</span>
        </div>
        <div class="profile-head-info">
          ${(roles.length || card.boosting_since) ? `<div class="profile-badges">
            ${roles.map(r => roleBadgeHTML(r)).join('')}
            ${card.boosting_since ? `<span class="role-badge booster-badge"><i class="bi bi-rocket-takeoff-fill"></i> Booster</span>` : ''}
          </div>` : ''}
          <h2>${esc(card.name || 'Unknown')}</h2>
          <p class="profile-username">@${esc(card.username || 'unknown')}</p>
        </div>
      </div>

      <div class="profile-stats-grid">
        ${statTiles.map(t => `
          <div class="profile-stat">
            <span class="profile-stat-label">${esc(t.label)}</span>
            <span class="profile-stat-value">${esc(t.value)}</span>
            ${t.sub ? `<span class="profile-stat-sub">${esc(t.sub)}</span>` : ''}
          </div>`).join('')}
      </div>

      <div class="profile-section">
        <div class="profile-section-title"><i class="bi bi-stars"></i> Intro</div>
        ${introBlock}
        ${hiddenSelfNote}
      </div>

      ${staffHtml}

    </article>
  `;
}

function renderLoginRequired(container, opts = {}) {
  const title = opts.title || 'Members only';
  const desc = opts.desc || 'Log in with Discord to view this page. Only members of the Area 69 server can log in.';
  container.innerHTML = `
    <div class="page-section auth-page">
      <div class="card auth-card">
        <div class="auth-icon"><i class="bi bi-shield-lock"></i></div>
        <h2>${esc(title)}</h2>
        <p>${esc(desc)}</p>
        <a href="${esc(loginUrl())}" class="btn btn-primary"><i class="bi bi-discord"></i> Login with Discord</a>
        <p class="auth-hint">You need to be in the <a href="https://discord.gg/E4GCWzWthx" target="_blank" rel="noreferrer">Area 69 Discord server</a> to log in.</p>
      </div>
    </div>
  `;
}

function renderMessagePanel(container, title, message, backHref, backLabel) {
  container.innerHTML = `
    <div class="page-section auth-page">
      <div class="card auth-card">
        <div class="auth-icon"><i class="bi bi-exclamation-circle"></i></div>
        <h2>${esc(title)}</h2>
        <p>${esc(message)}</p>
        <a href="${esc(backHref)}" class="btn btn-ghost" data-link><i class="bi bi-arrow-left"></i> ${esc(backLabel)}</a>
      </div>
    </div>
  `;
}

// Two-step inline confirm for destructive actions (warn, kick, ban, clear...).
function armConfirm(slot, opts) {
  if (!slot) return;
  slot.dataset.armed = '1';
  slot.innerHTML = `<span class="owner-confirm">
    <span class="owner-confirm-q"><i class="bi bi-exclamation-triangle"></i> ${esc(opts.question)}</span>
    <button type="button" class="btn btn-danger btn-sm" data-confirm-yes>${esc(opts.confirmLabel || 'Yes')}</button>
    <button type="button" class="btn btn-ghost btn-sm" data-confirm-no>Cancel</button>
  </span>`;
  const yes = slot.querySelector('[data-confirm-yes]');
  const no = slot.querySelector('[data-confirm-no]');
  no.addEventListener('click', () => {
    delete slot.dataset.armed;
    if (typeof opts.restore === 'function') opts.restore();
  });
  yes.addEventListener('click', async () => {
    yes.disabled = true;
    no.disabled = true;
    yes.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Working...';
    const ok = await opts.run();
    if (ok === false) {
      delete slot.dataset.armed;
      if (typeof opts.restore === 'function') opts.restore();
    }
  });
}

function attachShareButtons(container) {
  container.querySelectorAll('[data-share-kind]').forEach(btn => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.shareKind;
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<i class="bi bi-arrow-repeat spin"></i> Sharing...`;
      try {
        const data = await Auth.api('/api/me/share-card', {
          method: 'POST',
          body: JSON.stringify({ kind }),
        });
        showNotification(data.message || 'Card shared!', 'success');
      } catch (err) {
        showNotification(err.message || 'Could not share card.', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = original;
      }
    });
  });
}

// -- PAGE: HOME ----------------------------------------------

async function renderHome(container) {
  container.innerHTML = `
    <section class="hero-section">
      <div class="hero-content">
        <div class="hero-eyebrow">
          <span class="pill-badge"><span class="status-dot"></span>Live Server</span>
        </div>
        <h1 class="hero-title">
          <span class="gradient-text">Area 69</span>
          <span class="hero-subtitle-line">No Filters. No Limits. Just Vibes.</span>
        </h1>
        <p class="hero-desc">
          A chill, welcoming Discord community where you can talk about anything, meet new people, play games, enjoy movie nights, listen to music, and more. We're still growing, so come join us and be part of something we're building together.
        </p>
        <div class="hero-actions">
          <a href="https://discord.gg/E4GCWzWthx" target="_blank" rel="noreferrer" class="btn btn-primary">
            <i class="bi bi-discord"></i> Join Discord
          </a>
          <a href="/features" class="btn btn-ghost" data-link>
            <i class="bi bi-arrow-right"></i> Explore the Community
          </a>
        </div>
      </div>

      <div class="hero-stats">
        <div class="stat-card">
          <div class="stat-icon-wrap"><i class="bi bi-people-fill"></i></div>
          <div class="stat-body">
            <span class="stat-value" id="s-members">...</span>
            <span class="stat-label">Total Members</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon-wrap" style="background:rgba(67,181,129,0.1); border-color:rgba(67,181,129,0.2); color:#43b581;">
            <i class="bi bi-circle-fill" style="font-size:0.7rem;"></i>
          </div>
          <div class="stat-body">
            <span class="stat-value" id="s-online">...</span>
            <span class="stat-label">Online Now</span>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon-wrap" style="background:rgba(90,215,255,0.1); border-color:rgba(90,215,255,0.22); color:#5ad7ff;">
            <i class="bi bi-rocket-takeoff-fill"></i>
          </div>
          <div class="stat-body">
            <span class="stat-value" id="s-boost">...</span>
            <span class="stat-label">Server Boosts</span>
          </div>
        </div>
      </div>
    </section>

    <section class="home-hub">
      <div class="home-hub-head">
        <span class="section-eyebrow">Explore Area 69</span>
        <h2 class="home-hub-title">More than a chat room</h2>
      </div>
      <div class="home-hub-grid">
        <a href="/events" class="card home-hub-card" data-link>
          <div class="home-hub-icon"><i class="bi bi-calendar-event"></i></div>
          <h3>Events</h3>
          <p>Live and upcoming movie nights, game sessions and community hangouts.</p>
          <span class="home-hub-link">See what's on <i class="bi bi-arrow-right"></i></span>
        </a>
        <a href="/giveaways" class="card home-hub-card" data-link>
          <div class="home-hub-icon"><i class="bi bi-gift"></i></div>
          <h3>Giveaways</h3>
          <p>Win Nitro, roles and more. See what's running now and who took home the last prizes.</p>
          <span class="home-hub-link">View giveaways <i class="bi bi-arrow-right"></i></span>
        </a>
        <a href="/leaderboards" class="card home-hub-card" data-link>
          <div class="home-hub-icon"><i class="bi bi-bar-chart-line"></i></div>
          <h3>Leaderboards</h3>
          <p>Daily, weekly, monthly and all-time top chatters - see who's leading the conversation.</p>
          <span class="home-hub-link">See rankings <i class="bi bi-arrow-right"></i></span>
        </a>
        <a href="/reviews" class="card home-hub-card" data-link>
          <div class="home-hub-icon"><i class="bi bi-star"></i></div>
          <h3>Reviews</h3>
          <p>Real ratings and honest words from the people who hang out here every day.</p>
          <span class="home-hub-link">Read reviews <i class="bi bi-arrow-right"></i></span>
        </a>
      </div>
    </section>
  `;

  try {
    const stats = await ApiService.getStats();
    const set = (id, val) => { const el = container.querySelector(id); if (el) el.textContent = val; };
    set('#s-members', Number(stats.members || 0).toLocaleString());
    set('#s-online', Number(stats.online || 0).toLocaleString());
    set('#s-boost', stats.boostCount !== undefined ? `${stats.boostCount} (Lvl ${stats.boostLevel})` : `Level ${stats.boostLevel}`);
  } catch (e) {
    console.error('Stats fetch failed', e);
  }
}

// -- PAGE: FEATURES ------------------------------------------

function renderFeatures(container) {
  const community = [
    {
      icon: 'bi-chat-dots-fill',
      title: 'Talk About Anything',
      body: 'Random conversations, deep discussions, hot takes, or everyday life. No topic is off the table.',
    },
    {
      icon: 'bi-people-fill',
      title: 'Find Your People',
      body: 'Meet new faces, make genuine connections, and turn familiar usernames into familiar friends.',
      href: '/members',
      linkLabel: 'Meet the community',
    },
    {
      icon: 'bi-mic-fill',
      title: 'The VC Never Sleeps',
      body: 'Drop into voice, listen to music, have a conversation, or simply hang out.',
    },
  ];

  const experience = [
    {
      icon: 'bi-controller',
      title: 'Game Together',
      body: "From casual gaming to competitive sessions, there's always room for another player.",
    },
    {
      icon: 'bi-film',
      title: 'Movie Nights & More',
      body: 'Enjoy movies and shared experiences with the community.',
      href: '/events',
      linkLabel: 'See upcoming events',
    },
    {
      icon: 'bi-music-note-beamed',
      title: 'Music & Chill',
      body: "Share the music you're into, tune in together, and enjoy the atmosphere.",
    },
    {
      icon: 'bi-gift-fill',
      title: 'Giveaways & Rewards',
      body: 'Exciting giveaways, exclusive perks, and prizes waiting to be claimed.',
      href: '/giveaways',
      linkLabel: 'View giveaways',
    },
  ];

  const explore = [
    {
      icon: 'bi-cash-coin',
      title: 'Your Own Little Economy',
      body: 'Earn, collect, trade, and build your fortune with our server economy.',
    },
    {
      icon: 'bi-trophy-fill',
      title: 'Make Your Mark',
      body: "Stay active, climb the rankings, and earn your place among the community's most familiar faces.",
      href: '/leaderboards',
      linkLabel: 'See leaderboards',
    },
    {
      icon: 'bi-palette-fill',
      title: 'Your Space, Your Identity',
      body: 'Personalize your profile, show off your personality, and let the community get to know you.',
      href: '/dashboard',
      linkLabel: 'Make it yours',
    },
  ];

  const cardHTML = (item) => `
    <article class="card showcase-card">
      <span class="showcase-card-watermark" aria-hidden="true"><i class="bi ${item.icon}"></i></span>
      <span class="showcase-card-icon" aria-hidden="true"><i class="bi ${item.icon}"></i></span>
      <h3>${item.title}</h3>
      <p>${item.body}</p>
      ${item.href ? `<a href="${item.href}" class="showcase-card-link" data-link>${item.linkLabel} <i class="bi bi-arrow-right"></i></a>` : ''}
    </article>
  `;

  container.innerHTML = `
    <div class="page-section showcase-page">
      <section class="showcase-hero" aria-labelledby="showcase-hero-title">
        <div class="showcase-hero-copy">
          <span class="pill-badge"><span class="status-dot"></span> Welcome to Area 69</span>
          <h1 class="showcase-title" id="showcase-hero-title">There's Always a <span class="showcase-title-accent">Place Here.</span></h1>
          <p class="showcase-lead">A community without limits on what you can talk about or how you spend your time. Meet people, find your crowd, and make yourself at home.</p>
          <div class="showcase-actions">
            <a href="https://discord.gg/E4GCWzWthx" target="_blank" rel="noreferrer" class="btn btn-primary"><i class="bi bi-discord"></i> Join Area 69</a>
            <a href="#community" class="btn btn-ghost"><i class="bi bi-compass"></i> See What's Inside</a>
          </div>
        </div>
        <div class="showcase-hero-visual" aria-hidden="true">
          <div class="showcase-hero-glow"></div>
          <div class="showcase-moment showcase-moment-1">
            <span class="showcase-moment-icon"><i class="bi bi-chat-heart-fill"></i></span>
            <div class="showcase-moment-text"><strong>Talk about anything</strong><span>No topic off the table</span></div>
          </div>
          <div class="showcase-moment showcase-moment-2">
            <span class="showcase-moment-icon"><i class="bi bi-music-note-beamed"></i></span>
            <div class="showcase-moment-text"><strong>Music in the VC</strong><span>Tune in and hang out</span></div>
            <span class="showcase-eq"><i></i><i></i><i></i><i></i></span>
          </div>
          <div class="showcase-moment showcase-moment-3">
            <span class="showcase-moment-icon"><i class="bi bi-controller"></i></span>
            <div class="showcase-moment-text"><strong>Game Together</strong><span>Always room for one more</span></div>
          </div>
          <div class="showcase-hero-badge">
            <img src="/logo-128.png" alt="" class="showcase-hero-logo" loading="lazy">
            <span><strong>Area 69</strong><small>Talk About Anything, Anytime.</small></span>
          </div>
        </div>
      </section>

      <section class="showcase-section showcase-section-community" id="community" aria-labelledby="showcase-community-title">
        <div class="showcase-section-head">
          <span class="showcase-eyebrow"><i class="bi bi-people-fill"></i> The Community</span>
          <h2 class="showcase-section-title" id="showcase-community-title">Find your people, <span class="showcase-serif">one conversation at a time.</span></h2>
          <p class="showcase-section-sub">A place to be yourself, say what's on your mind, and enjoy the company.</p>
        </div>
        <div class="showcase-grid showcase-grid-3">${community.map(cardHTML).join('')}</div>
      </section>

      <section class="showcase-section showcase-section-experience" aria-labelledby="showcase-experience-title">
        <div class="showcase-section-head">
          <span class="showcase-eyebrow"><i class="bi bi-stars"></i> The Experience</span>
          <h2 class="showcase-section-title" id="showcase-experience-title">There's always <span class="showcase-serif">something happening.</span></h2>
          <p class="showcase-section-sub">Games, movie nights, music and rewards — pick your kind of fun.</p>
        </div>
        <div class="showcase-grid showcase-grid-4">${experience.map(cardHTML).join('')}</div>
      </section>

      <section class="showcase-section showcase-section-explore" aria-labelledby="showcase-explore-title">
        <div class="showcase-section-head">
          <span class="showcase-eyebrow"><i class="bi bi-compass-fill"></i> More to Explore</span>
          <h2 class="showcase-section-title" id="showcase-explore-title">A little more <span class="showcase-serif">to call your own.</span></h2>
          <p class="showcase-section-sub">Build your fortune, climb the ranks, and make your profile unmistakably you.</p>
        </div>
        <div class="showcase-grid showcase-grid-3">${explore.map(cardHTML).join('')}</div>
      </section>

      <section class="showcase-final" aria-labelledby="showcase-final-title">
        <div class="showcase-final-glow" aria-hidden="true"></div>
        <span class="showcase-final-eyebrow">Come say hi</span>
        <h2 class="showcase-final-title" id="showcase-final-title">Your Next Favorite <span class="showcase-serif showcase-final-serif">Place Awaits.</span></h2>
        <p class="showcase-final-text">Come for the conversations. Stay for the people. Become part of Area 69. 💗</p>
        <a href="https://discord.gg/E4GCWzWthx" target="_blank" rel="noreferrer" class="btn btn-primary showcase-final-btn"><i class="bi bi-discord"></i> Join Area 69</a>
        <div class="showcase-final-links" aria-label="Keep exploring Area 69">
          <a href="/events" data-link><i class="bi bi-calendar-event"></i> Events</a>
          <a href="/giveaways" data-link><i class="bi bi-gift"></i> Giveaways</a>
          <a href="/leaderboards" data-link><i class="bi bi-bar-chart-line"></i> Leaderboards</a>
          <a href="/reviews" data-link><i class="bi bi-star"></i> Reviews</a>
          <a href="/members" data-link><i class="bi bi-people"></i> Members</a>
          <a href="/dashboard" data-link><i class="bi bi-grid-1x2"></i> Dashboard</a>
        </div>
      </section>
    </div>
  `;
}

// -- PAGE: STAFF ---------------------------------------------

async function renderStaff(container) {
  container.innerHTML = `
    <div class="page-section">
      <div class="section-header">
        <span class="section-eyebrow">The Team</span>
        <h2 class="section-title">Meet the people behind Area 69</h2>
        <p class="section-subtitle">Our team keeps the server running, the community safe, and the vibes immaculate.</p>
      </div>
      <div class="staff-grid" id="staff-grid">
        <div class="card" style="text-align:center; padding:2rem; grid-column:1/-1;">
          <p style="color:var(--text-muted); font-family:var(--font-mono); font-size:0.85rem;">// fetching staff data...</p>
        </div>
      </div>
    </div>
  `;

  try {
    const rawStaff = await ApiService.getStaff();
    const grid = container.querySelector('#staff-grid');

    const ROLE_MAP = {
      "1476496400198926366": "Appeal Mod",
      "1476303275337847038": "Ticket Mod",
      "1502195809817726986": "Application Mod"
    };

    const staffMap = {};
    const orderedStaff = [];

    rawStaff.forEach(m => {
      if (!staffMap[m.id]) {
        const { roles: apiRoles, ...rest } = m;
        staffMap[m.id] = { ...rest, roles: [], apiRoles: apiRoles || [] };
        orderedStaff.push(staffMap[m.id]);
      }

      const target = staffMap[m.id];
      const addRole = (rName, rColor) => {
        const mappedName = ROLE_MAP[rName] || rName;
        if (!target.roles.find(existing => existing.name === mappedName)) {
          target.roles.push({ name: mappedName, color: rColor || '#2f7bff' });
        }
      };

      if (m.role) {
        const rawRoles = m.role.split(',').map(s => s.trim());
        const rawColors = m.roleColor ? m.roleColor.split(',').map(s => s.trim()) : [];
        rawRoles.forEach((r, idx) => {
          addRole(r, rawColors[idx] || rawColors[0] || m.roleColor);
        });
      }

      if (Array.isArray(target.apiRoles)) {
        target.apiRoles.forEach(r => {
          if (typeof r === 'string') addRole(r, '#2f7bff');
          else if (r && r.name) addRole(r.name, r.color);
          else if (r && r.id) addRole(r.id, r.color);
        });
      }
    });

    if (orderedStaff.length > 0) {
      grid.innerHTML = orderedStaff.map(m => {
        const socials = (m.profile && m.profile.socials) || {};
        const socialEntries = Object.entries(socials).filter(([k, v]) => k in SOCIALS && v);
        const likeCount = Math.max(0, Number(m.like_count || 0));
        return `
        <div class="card staff-card" data-link data-href="/staff/${esc(m.id)}" role="link" tabindex="0" aria-label="View ${esc(m.name)}'s staff profile">
          <div class="staff-avatar-wrap">
            <img src="${esc(secureUrl(m.avatar || '/logo-128.png'))}" alt="${esc(m.name)}" class="staff-avatar" loading="lazy">
            ${m.avatarDecoration ? `<img src="${esc(secureUrl(m.avatarDecoration))}" class="staff-avatar-decoration" alt="" loading="lazy">` : ''}
            <span class="staff-status-svg" title="${esc(m.status)}">${statusSVG(m.status)}</span>
          </div>
          <div class="staff-info">
            <div class="staff-name-row">
              <h3>${esc(m.name)}</h3>
            </div>
            <p class="staff-username">@${esc(m.username)}</p>
            <div class="staff-roles-wrap" style="display:flex; flex-direction:column; align-items:center; gap:6px; margin-top:8px;">
              ${m.roles.map(r => roleBadgeHTML(r)).join('')}
            </div>
            <span class="member-tile-likes staff-tile-likes" title="Profile likes"><i class="bi bi-heart-fill"></i> ${likeCount} ${likeCount === 1 ? 'like' : 'likes'}</span>
          </div>
          <div class="staff-card-actions">
            ${socialEntries.length ? `<div class="staff-card-socials">${socialEntries.map(([k, url]) => `
              <a href="${esc(secureUrl(url))}" target="_blank" rel="noopener noreferrer" class="staff-social-icon" title="${esc(SOCIALS[k].label)}" aria-label="${esc(SOCIALS[k].label)}" onclick="event.stopPropagation()"><i class="bi ${SOCIALS[k].icon}"></i></a>
            `).join('')}</div>` : ''}
          </div>
        </div>
      `;
      }).join('');
    } else {
      grid.innerHTML = '<p style="text-align:center; color:var(--text-muted);">No staff members found.</p>';
    }
  } catch (e) {
    console.error('Staff fetch failed', e);
  }
}

async function renderStaffProfile(container, params = {}) {
  container.innerHTML = `
    <div class="page-section profile-page">
      <div class="card" style="text-align:center; padding:2rem;">
        <p style="color:var(--text-muted); font-family:var(--font-mono); font-size:0.85rem;">// loading staff profile...</p>
      </div>
    </div>`;

  let payload;
  try {
    payload = await Auth.api(`/api/staff/${encodeURIComponent(params.id)}`);
  } catch (e) {
    renderMessagePanel(container, 'Staff member not found', e.message || 'We could not find that staff member.', '/staff', 'Back to Staff');
    return;
  }

  const isSelf = !!(Auth.user && String(Auth.user.id) === String(payload.card.id));
  container.innerHTML = `
    <div class="page-section profile-page">
      <div class="profile-topbar">
        <a href="/staff" class="back-link" data-link><i class="bi bi-arrow-left"></i> Back to Staff</a>
        <div class="profile-actions">
          ${profileLikeHTML(payload, isSelf, { showCountWhenUnavailable: true, countTitle: isSelf ? 'Members who liked your profile' : 'Staff profile likes' })}
          ${isSelf ? `
            <a href="/dashboard" class="btn btn-ghost btn-sm" data-link><i class="bi bi-pencil"></i> Edit Staff Profile</a>
            <button type="button" class="btn btn-primary btn-sm" data-share-kind="staff"><i class="bi bi-discord"></i> Share Staff Card</button>
          ` : ''}
        </div>
      </div>
      ${renderCardHTML(payload, { variant: 'staff', isSelf })}
    </div>
  `;
  attachShareButtons(container);
  bindProfileLike(container, payload);
}

// -- PAGE: MEMBERS -------------------------------------------

async function renderMembers(container) {
  if (!Auth.user) {
    renderLoginRequired(container, {
      title: 'Member Directory',
      desc: 'Log in with Discord to browse Area 69 members and view their cards.',
    });
    return;
  }

  container.innerHTML = `
    <div class="page-section">
      <div class="section-header">
        <span class="section-eyebrow">The Community</span>
        <h2 class="section-title">Find Area 69 members</h2>
        <p class="section-subtitle">Search by name, username, or user ID. Click any card to view that member's profile and intro.</p>
      </div>
      <div class="members-toolbar">
        <div class="search-box">
          <i class="bi bi-search"></i>
          <input id="member-search" type="search" placeholder="Search members..." autocomplete="off" maxlength="100" aria-label="Search members">
        </div>
        <span class="members-count" id="member-count"></span>
      </div>
      <div id="members-grid" class="members-grid">
        <div class="card" style="grid-column:1/-1; text-align:center; padding:2rem;">
          <p style="color:var(--text-muted); font-family:var(--font-mono); font-size:0.85rem;">// loading members...</p>
        </div>
      </div>
      <div class="pagination" id="members-pagination"></div>
    </div>
  `;

  const grid = container.querySelector('#members-grid');
  const pagination = container.querySelector('#members-pagination');
  const countEl = container.querySelector('#member-count');
  const searchInput = container.querySelector('#member-search');
  let currentQuery = '';
  let currentPage = 1;
  let debounceTimer = null;

  async function load(query, page) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; padding:2rem;"><p style="color:var(--text-muted); font-family:var(--font-mono); font-size:0.85rem;">// loading members...</p></div>`;
    pagination.innerHTML = '';
    try {
      const data = await Auth.api(`/api/members?q=${encodeURIComponent(query)}&page=${page}`);
      currentPage = data.page;
      countEl.textContent = `${data.total} member${data.total === 1 ? '' : 's'}${data.query ? ` matching "${data.query}"` : ''}`;

      if (!data.members.length) {
        grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; padding:2rem;"><p style="color:var(--text-muted);">No members found.</p></div>`;
      } else {
        grid.innerHTML = data.members.map(m => `
          <a href="/member/${esc(m.id)}" class="card member-tile" data-link>
            <div class="member-tile-avatar-wrap">
              <img src="${esc(secureUrl(m.avatar || '/logo-128.png'))}" alt="${esc(m.name)}" class="member-tile-avatar" loading="lazy">
              ${m.avatar_decoration ? `<img src="${esc(secureUrl(m.avatar_decoration))}" class="member-tile-decoration" alt="" loading="lazy">` : ''}
              <span class="staff-status-svg" title="${esc(m.status)}">${statusSVG(m.status)}</span>
            </div>
            <h4>${esc(m.name)}</h4>
            <span class="member-tile-username">@${esc(m.username)}</span>
            <div class="member-tile-badges">
              ${m.is_staff ? roleBadgeHTML({ name: m.staff_role, color: m.staff_role_color }) : `<span class="role-badge role-muted">Member</span>`}
            </div>
            <span class="member-tile-likes" title="Profile likes"><i class="bi bi-heart-fill"></i> ${Number(m.like_count || 0)} ${Number(m.like_count || 0) === 1 ? 'like' : 'likes'}</span>
            ${m.has_intro ? `<span class="member-tile-intro-flag"><i class="bi bi-stars"></i> Intro added</span>` : ''}
          </a>
        `).join('');
      }

      if (data.total_pages > 1) {
        pagination.innerHTML = `
          <button type="button" id="members-prev" ${data.page <= 1 ? 'disabled' : ''}><i class="bi bi-chevron-left"></i> Previous</button>
          <span class="pagination-info">Page <input type="number" id="members-page-jump" min="1" max="${data.total_pages}" value="${data.page}" style="width:64px; padding:0.28rem 0.5rem; font-size:0.82rem; background:rgba(5,7,16,0.7); border:1px solid var(--border); border-radius:6px; color:var(--text-primary); text-align:center;"> of ${data.total_pages}</span>
          <button type="button" id="members-next" ${data.page >= data.total_pages ? 'disabled' : ''}>Next <i class="bi bi-chevron-right"></i></button>
        `;
        const prev = pagination.querySelector('#members-prev');
        const next = pagination.querySelector('#members-next');
        const jumpInput = pagination.querySelector('#members-page-jump');
        if (prev) prev.addEventListener('click', () => load(currentQuery, data.page - 1));
        if (next) next.addEventListener('click', () => load(currentQuery, data.page + 1));
        if (jumpInput) {
          jumpInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const target = Math.max(1, Math.min(data.total_pages, Number(jumpInput.value) || 1));
              jumpInput.value = target;
              load(currentQuery, target);
            }
          });
          jumpInput.addEventListener('change', () => {
            const target = Math.max(1, Math.min(data.total_pages, Number(jumpInput.value) || 1));
            jumpInput.value = target;
          });
        }
      }
      attachBtnListeners();
    } catch (e) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; padding:2rem;"><p style="color:#ff8080;">${esc(e.message || 'Could not load members.')}</p></div>`;
    }
  }

  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      currentQuery = searchInput.value.trim();
      load(currentQuery, 1);
    }, 300);
  });

  await load('', 1);
}

// -- PAGE: LIKES (Feature #5) ---------------------------------

function profileLikeHTML(payload, isSelf, opts = {}) {
  const count = Math.max(0, Number(payload.like_count || 0));
  const statTitle = opts.countTitle || 'Members who liked your profile';
  const countOnly = `<span class="like-stat" title="${esc(statTitle)}"><i class="bi bi-heart-fill"></i> <strong id="profile-like-count">${count}</strong> <span id="profile-like-label">${count === 1 ? 'like' : 'likes'}</span></span>`;
  if (isSelf) return countOnly;
  if (payload.can_like === false) return opts.showCountWhenUnavailable ? countOnly : '';
  const liked = !!payload.liked_by_viewer;
  return `<button type="button" class="btn btn-like${liked ? ' is-liked' : ''}" id="profile-like-btn" data-user-id="${esc(payload.card.id)}" aria-pressed="${liked ? 'true' : 'false'}">
      <i class="bi ${liked ? 'bi-heart-fill' : 'bi-heart'}"></i>
      <span class="btn-like-label">${liked ? 'Liked' : 'Like'}</span>
      <span class="btn-like-count" id="profile-like-count">${count}</span>
    </button>`;
}

function bindProfileLike(container, payload) {
  const likeBtn = container.querySelector('#profile-like-btn');
  if (!likeBtn || !payload || !payload.card) return;
  const paintLike = () => {
    const liked = !!payload.liked_by_viewer;
    const count = Math.max(0, Number(payload.like_count || 0));
    likeBtn.classList.toggle('is-liked', liked);
    likeBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');
    const icon = likeBtn.querySelector('i');
    if (icon) icon.className = `bi ${liked ? 'bi-heart-fill' : 'bi-heart'}`;
    const label = likeBtn.querySelector('.btn-like-label');
    if (label) label.textContent = liked ? 'Liked' : 'Like';
    const countEl = likeBtn.querySelector('.btn-like-count');
    if (countEl) countEl.textContent = String(count);
  };
  likeBtn.addEventListener('click', async () => {
    if (likeBtn.dataset.busy === '1') return;
    likeBtn.dataset.busy = '1';
    likeBtn.disabled = true;
    likeBtn.classList.add('is-busy');
    try {
      const data = await Auth.api(`/api/members/${encodeURIComponent(payload.card.id)}/like`, { method: 'POST' });
      payload.liked_by_viewer = !!data.liked;
      payload.like_count = Math.max(0, Number(data.like_count || 0));
      payload.card.liked_by_viewer = payload.liked_by_viewer;
      payload.card.like_count = payload.like_count;
      paintLike();
      showNotification(data.liked ? 'Profile liked!' : 'Like removed.', 'success');
      Notifications.refreshCount();
    } catch (e) {
      showNotification(e.message || 'Could not update like.', 'error');
    } finally {
      likeBtn.dataset.busy = '';
      likeBtn.disabled = false;
      likeBtn.classList.remove('is-busy');
    }
  });
}

async function renderMemberProfile(container, params = {}) {
  if (!Auth.user) {
    renderLoginRequired(container, {
      title: 'Member Profile',
      desc: 'Log in with Discord to view member profiles.',
    });
    return;
  }

  let payload;
  try {
    payload = await Auth.api(`/api/members/${params.id}`);
  } catch (e) {
    renderMessagePanel(container, 'Member not found', e.message || 'We could not find that member.', '/members', 'Back to Members');
    return;
  }

  const isSelf = !!(Auth.user && String(Auth.user.id) === String(payload.card.id));
  const staffLink = payload.card.is_staff
    ? `<a href="/staff/${esc(payload.card.id)}" class="staff-cross-link" data-link><i class="bi bi-shield-check"></i> Staff member - view staff profile</a>`
    : '';

  container.innerHTML = `
    <div class="page-section profile-page">
      <div class="profile-topbar">
        <a href="/members" class="back-link" data-link><i class="bi bi-arrow-left"></i> Back to Members</a>
        <div class="profile-actions">
          ${profileLikeHTML(payload, isSelf)}
          ${isSelf ? `
            <a href="/dashboard" class="btn btn-ghost btn-sm" data-link><i class="bi bi-pencil"></i> Edit My Intro</a>
            <button type="button" class="btn btn-primary btn-sm" data-share-kind="member"><i class="bi bi-discord"></i> Share My Card</button>
          ` : ''}
        </div>
      </div>
      ${renderCardHTML(payload, { variant: 'member', isSelf })}
      ${staffLink ? `<div>${staffLink}</div>` : ''}
    </div>
  `;
  attachShareButtons(container);
  bindProfileLike(container, payload);
}

// -- PAGE: NOTIFICATIONS --------------------------------------

function safeNotificationUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function notificationItemHTML(n, index) {
  const actor = (n.actor && typeof n.actor === 'object') ? n.actor : null;
  const icon = /^bi-[a-z0-9-]+$/i.test(String(n.icon || '')) ? n.icon : 'bi-bell';
  const url = safeNotificationUrl(n.url);
  const unread = !n.read;
  const visual = (actor && actor.avatar)
    ? `<img src="${esc(secureUrl(actor.avatar))}" alt="" class="notif-item-avatar" loading="lazy">`
    : `<span class="notif-item-icon"><i class="bi ${esc(icon)}"></i></span>`;
  const external = /^https?:\/\//i.test(url);
  return `
    <article class="notif-item${unread ? ' is-unread' : ''}" data-id="${esc(n.id)}" data-index="${index}">
      ${visual}
      <div class="notif-item-body">
        <div class="notif-item-top">
          <strong class="notif-item-title">${esc(n.title || 'Notification')}</strong>
          <span class="notif-item-time" title="${esc(fmtDateTime(n.created_at))}">${esc(fmtAgo(n.created_at))}</span>
        </div>
        <p class="notif-item-msg">${esc(n.message || '')}</p>
        ${(url || unread) ? `<div class="notif-item-actions">
          ${url ? `<a href="${esc(url)}" class="notif-item-link"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>Open <i class="bi bi-arrow-right"></i></a>` : ''}
          ${unread ? `<button type="button" class="notif-mark-btn" data-mark-read><i class="bi bi-check2"></i> Mark as read</button>` : ''}
        </div>` : ''}
      </div>
      ${unread ? '<span class="notif-unread-dot" aria-label="Unread"></span>' : ''}
    </article>`;
}

async function renderNotifications(container) {
  if (!Auth.user) {
    renderLoginRequired(container, {
      title: 'Notifications',
      desc: 'Log in with Discord to see your likes, announcements, events and giveaway updates.',
    });
    return;
  }

  container.innerHTML = `
    <div class="page-section notif-page">
      <div class="notif-header">
        <div>
          <span class="section-eyebrow">Your Activity</span>
          <h1 class="notif-title">Notifications</h1>
          <p class="notif-subtitle" id="notif-summary">Loading notifications...</p>
        </div>
        <div class="notif-header-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="notif-mark-all" disabled><i class="bi bi-check2-all"></i> Mark all as read</button>
        </div>
      </div>
      <div class="notif-list" id="notif-list">${loadingPanelHTML('Loading notifications...')}</div>
    </div>
  `;

  const listEl = container.querySelector('#notif-list');
  const summaryEl = container.querySelector('#notif-summary');
  const markAllBtn = container.querySelector('#notif-mark-all');

  let items = [];
  let unread = 0;

  Notifications.setPageHandler(ev => {
    const kind = ev.kind;
    if (kind === 'added') {
      const notif = ev.notification;
      if (!notif || !notif.id) return;
      // Avoid duplicates if the same notification is already in the list
      if (items.some(n => n.id === notif.id)) return;
      items.unshift(notif);
      if (!notif.read) unread += 1;
      paintList();
      paintSummary();
    } else if (kind === 'removed') {
      const key = ev.dedupe_key;
      if (key) {
        items = items.filter(n => n.dedupe_key !== key);
        paintList();
        paintSummary();
      }
    } else if (kind === 'read') {
      const nid = ev.notification_id;
      const item = items.find(n => n.id === nid);
      if (item && !item.read) {
        item.read = true;
        unread = Math.max(0, unread - 1);
        paintList();
        paintSummary();
      }
    } else if (kind === 'read_all') {
      items.forEach(n => { n.read = true; });
      unread = 0;
      paintList();
      paintSummary();
    }
  });

  function paintSummary() {
    if (!items.length) {
      summaryEl.textContent = 'No notifications yet. Likes, announcements, events, AFK and giveaway updates will show up here.';
    } else if (unread > 0) {
      summaryEl.textContent = `You have ${unread} unread notification${unread === 1 ? '' : 's'}.`;
    } else {
      summaryEl.textContent = "You're all caught up.";
    }
    markAllBtn.disabled = unread === 0;
    Notifications.setBadge(unread);
  }

  function paintList() {
    if (!items.length) {
      listEl.innerHTML = `<div class="card state-panel notif-empty">
        <div class="state-icon"><i class="bi bi-bell-slash"></i></div>
        <h3>No notifications yet</h3>
        <p>When someone likes your profile, or there's a new announcement, event, giveaway or AFK update, it will appear here.</p>
        <div class="state-actions"><a href="/members" class="btn btn-primary btn-sm" data-link><i class="bi bi-people"></i> Browse Members</a></div>
      </div>`;
      return;
    }
    listEl.innerHTML = items.map((n, i) => notificationItemHTML(n, i)).join('');
  }

  async function markRead(index) {
    const item = items[index];
    if (!item || item.read) return;
    try {
      const data = await Auth.api(`/api/notifications/${encodeURIComponent(item.id)}/read`, { method: 'POST' });
      item.read = true;
      unread = Number.isFinite(Number(data.unread_count))
        ? Math.max(0, Number(data.unread_count))
        : Math.max(0, unread - 1);
      paintList();
      paintSummary();
    } catch (e) {
      showNotification(e.message || 'Could not mark notification as read.', 'error');
    }
  }

  listEl.addEventListener('click', async (e) => {
    const row = e.target.closest('.notif-item');
    if (!row) return;
    const index = Number(row.dataset.index);
    const item = items[index];
    if (!item) return;

    const link = e.target.closest('.notif-item-link');
    if (link) {
      const href = link.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) {
        if (!item.read) markRead(index);
        return; // opens in a new tab
      }
      e.preventDefault();
      if (!item.read) await markRead(index);
      if (href) navigateTo(href);
      return;
    }

    if (e.target.closest('[data-mark-read]')) {
      e.preventDefault();
      await markRead(index);
      return;
    }

    if (!item.read) await markRead(index);
  });

  markAllBtn.addEventListener('click', async () => {
    if (markAllBtn.disabled) return;
    const original = markAllBtn.innerHTML;
    markAllBtn.disabled = true;
    markAllBtn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Marking...';
    try {
      const data = await Auth.api('/api/notifications/read-all', { method: 'POST' });
      items.forEach(n => { n.read = true; });
      unread = Math.max(0, Number(data.unread_count || 0));
      paintList();
      paintSummary();
      showNotification(data.message || 'All notifications marked as read.', 'success');
    } catch (e) {
      showNotification(e.message || 'Could not mark notifications as read.', 'error');
    } finally {
      markAllBtn.innerHTML = original;
      markAllBtn.disabled = unread === 0;
    }
  });

  try {
    const data = await Auth.api('/api/notifications?limit=150');
    items = Array.isArray(data.notifications) ? data.notifications : [];
    items.forEach(n => { n.read = !!n.read; });
    unread = Number.isFinite(Number(data.unread_count))
      ? Math.max(0, Number(data.unread_count))
      : items.filter(n => !n.read).length;
    paintList();
    paintSummary();
  } catch (e) {
    listEl.innerHTML = errorPanelHTML('Could not load notifications', e.message || 'Please try again in a moment.', 'notif-retry');
    summaryEl.textContent = 'Something went wrong while loading your notifications.';
    markAllBtn.disabled = true;
    const retry = listEl.querySelector('#notif-retry');
    if (retry) retry.addEventListener('click', () => renderNotifications(container));
  }
}

// -- PAGE: DASHBOARD -----------------------------------------

function introFormHTML(state) {
  const intro = state.intro || {};
  return `
    <form id="intro-form" class="form-grid" novalidate>
      ${INTRO_FIELDS.map(f => {
    const value = esc(intro[f.key] || '');
    const attrs = `id="intro-${f.key}" name="${f.key}" maxlength="${f.max}" placeholder="${esc(f.placeholder)}"${f.type === 'number' ? ' type="number" min="13" max="99" inputmode="numeric"' : ' type="text"'}`;
    const control = f.textarea
      ? `<textarea ${attrs} rows="2">${value}</textarea>`
      : `<input ${attrs} value="${value}">`;
    return `
          <div class="field${f.wide ? ' wide' : ''}">
            <label for="intro-${f.key}"><i class="bi ${f.icon}"></i> ${esc(f.label)}</label>
            ${control}
          </div>`;
  }).join('')}
      <label class="check-row">
        <input type="checkbox" id="intro-visible" ${state.visible === false ? '' : 'checked'}>
        <span>Show my profile to other members</span>
      </label>
      <div class="form-actions">
        <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save Intro</button>
      </div>
    </form>
  `;
}

function staffFormHTML(state) {
  const staff = state.staff_profile || { bio: '', socials: {} };
  const socials = staff.socials || {};
  return `
    <form id="staff-form" class="form-grid" novalidate>
      <div class="field wide">
        <label for="staff-bio"><i class="bi bi-person-lines-fill"></i> Bio <span class="field-hint">(max 300 characters)</span></label>
        <textarea id="staff-bio" maxlength="300" rows="3" placeholder="Tell members a bit about yourself...">${esc(staff.bio || '')}</textarea>
      </div>
      ${Object.entries(SOCIALS).map(([key, meta]) => `
        <div class="field">
          <label for="social-${key}"><i class="bi ${meta.icon}"></i> ${esc(meta.label)}</label>
          <input id="social-${key}" type="url" maxlength="200" placeholder="https://..." value="${esc(socials[key] || '')}" onblur="this.value = formatSocialUrl('${key}', this.value)">
        </div>
      `).join('')}
      <div class="form-actions">
        <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save Staff Profile</button>
      </div>
    </form>
  `;
}

function availabilityHTML(state) {
  const card = state.card || state.user || {};
  const tz = card.timezone || '';
  const afk = card.afk_reason || '';
  return `
    <section class="card dashboard-section" id="availability-section">
      <h3><i class="bi bi-clock-history"></i> My Availability</h3>
      <p class="section-help">Timezone and AFK status are saved separately, so changing one never affects the other. Only you can change these for your account.</p>
      <form id="timezone-form" class="form-grid" novalidate>
        <div class="field">
          <label for="my-timezone"><i class="bi bi-clock"></i> Timezone</label>
          <input id="my-timezone" type="text" maxlength="64" placeholder="e.g. Asia/Kathmandu or UTC" value="${esc(tz)}">
          <span class="field-hint">Use a timezone name like Asia/Kathmandu, UTC or America/New_York (or an offset like UTC+05:45). Leave empty to clear.</span>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save Timezone</button>
        </div>
      </form>
      <form id="afk-form" class="form-grid" novalidate>
        <div class="field">
          <label for="my-afk"><i class="bi bi-moon"></i> AFK status</label>
          <input id="my-afk" type="text" maxlength="200" placeholder="Leave empty to turn AFK off" value="${esc(afk)}">
          <span class="field-hint">Your Discord nickname gets [AFK] in front while active. Leave empty to clear your AFK status and restore your name.</span>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save AFK</button>
        </div>
      </form>
    </section>
  `;
}

function ownerSettingsHTML(state) {
  if (!state.ownerSettings) {
    return `<section class="card dashboard-section owner-settings-card" id="owner-settings">
      <h3><i class="bi bi-sliders"></i> Owner Settings - Card Sharing</h3>
      <p class="section-help">// loading channels...</p>
    </section>`;
  }
  const settings = state.ownerSettings.settings || {};
  const channels = state.ownerSettings.channels || [];
  const options = channels.map(c => {
    const label = c.category ? `${c.category} / #${c.name}` : `#${c.name}`;
    return `<option value="${esc(c.id)}">${esc(label)}</option>`;
  }).join('');

  return `
    <section class="card dashboard-section owner-settings-card" id="owner-settings">
      <h3><i class="bi bi-sliders"></i> Owner Settings - Card Sharing</h3>
      <p class="section-help">Choose where member cards and staff cards get posted when someone clicks "Share". The bot needs permission to send messages and attach files in those channels.</p>
      <p class="section-help">For bot status, announcements, giveaways, other channels and the audit log, open the <a href="/owner" data-link class="owner-inline-link"><i class="bi bi-shield-lock"></i> Owner Panel</a>.</p>
      <form id="owner-settings-form" class="form-grid" novalidate>
        <div class="field">
          <label for="member-card-channel"><i class="bi bi-person-badge"></i> Member card channel</label>
          <select id="member-card-channel">
            <option value="">- Not set -</option>
            ${options}
          </select>
        </div>
        <div class="field">
          <label for="staff-card-channel"><i class="bi bi-shield-check"></i> Staff card channel</label>
          <select id="staff-card-channel">
            <option value="">- Not set -</option>
            ${options}
          </select>
        </div>
        <div class="field">
          <label for="share-cooldown"><i class="bi bi-hourglass-split"></i> Share cooldown (seconds)</label>
          <input id="share-cooldown" type="number" min="0" max="3600" value="${esc(settings.share_cooldown_seconds ?? 300)}">
          <span class="field-hint">0 = no cooldown. Applies per member, per card type.</span>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save Settings</button>
        </div>
      </form>
    </section>
  `;
}

function dashboardHTML(state) {
  const user = state.user || {};
  return `
    <div class="page-section">
      <div class="dashboard-header">
        <div>
          <span class="section-eyebrow">My Dashboard</span>
          <h1>Welcome back, ${esc(user.name || 'there')}</h1>
          <p>Manage your card, intro, availability${user.is_staff ? ', staff profile' : ''}${user.is_owner ? ' and website settings' : ''}.</p>
        </div>
        <div class="profile-actions">
          ${user.is_owner ? `<a href="/owner" class="btn btn-primary btn-sm" data-link><i class="bi bi-shield-lock"></i> Owner Panel</a>` : ''}
          <a href="/member/${esc(user.id)}" class="btn btn-ghost btn-sm" data-link><i class="bi bi-person-badge"></i> View My Card</a>
          <button type="button" id="logout-btn" class="btn btn-ghost btn-sm"><i class="bi bi-box-arrow-right"></i> Logout</button>
        </div>
      </div>

      <div class="dashboard-grid">
        <section class="card dashboard-section">
          <h3><i class="bi bi-person-badge"></i> My Card</h3>
          <p class="section-help">This is what other members see on your card. Share it to the member card channel on Discord with the button below.</p>
          <div class="dashboard-card-preview" id="member-card-preview">
            ${renderCardHTML(state, { variant: 'member', isSelf: true })}
          </div>
          <div class="card-preview-actions">
            <button type="button" class="btn btn-primary btn-sm" data-share-kind="member"><i class="bi bi-discord"></i> Share Member Card</button>
            <a href="/member/${esc(user.id)}" class="btn btn-ghost btn-sm" data-link><i class="bi bi-box-arrow-up-right"></i> Open Card Page</a>
          </div>
        </section>

        <section class="card dashboard-section">
          <h3><i class="bi bi-pencil-square"></i> Edit Intro</h3>
          <p class="section-help">Fill in whatever you want to share - every field is optional. Leave a field empty to hide it from your card.</p>
          ${introFormHTML(state)}
        </section>
      </div>

      ${availabilityHTML(state)}

      ${user.is_staff ? `
        <hr class="dashboard-divider">
        <div class="dashboard-grid">
          <section class="card dashboard-section">
            <h3><i class="bi bi-shield-check"></i> Staff Card</h3>
            <p class="section-help">Your staff card shows your staff roles, bio, socials and intro. Share it to the staff card channel on Discord.</p>
            <div class="dashboard-card-preview" id="staff-card-preview">
              ${renderCardHTML(state, { variant: 'staff', isSelf: true })}
            </div>
            <div class="card-preview-actions">
              <button type="button" class="btn btn-primary btn-sm" data-share-kind="staff"><i class="bi bi-discord"></i> Share Staff Card</button>
              <a href="/staff/${esc(user.id)}" class="btn btn-ghost btn-sm" data-link><i class="bi bi-box-arrow-up-right"></i> Open Staff Page</a>
            </div>
          </section>

          <section class="card dashboard-section">
            <h3><i class="bi bi-pencil-square"></i> Edit Staff Profile</h3>
            <p class="section-help">Add a short bio and links to your socials. They'll appear on your public staff profile and card.</p>
            ${staffFormHTML(state)}
          </section>
        </div>
      ` : ''}

      ${user.is_owner ? ownerSettingsHTML(state) : ''}
    </div>
  `;
}

async function renderDashboard(container) {
  if (!Auth.user) {
    renderLoginRequired(container, {
      title: 'My Dashboard',
      desc: 'Log in with Discord to view your member card and edit your intro.',
    });
    return;
  }

  const me = await Auth.refresh();
  if (!me) {
    renderLoginRequired(container, {
      title: 'My Dashboard',
      desc: 'Log in with Discord to view your member card and edit your intro.',
    });
    return;
  }

  const state = Object.assign({}, me, {
    ownerSettings: null,
  });

  function paint() {
    container.innerHTML = dashboardHTML(state);
    bindDashboardEvents();
    attachShareButtons(container);
    attachBtnListeners();
  }

  function bindDashboardEvents() {
    const logoutBtn = container.querySelector('#logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => Auth.logout());

    // Intro form
    const introForm = container.querySelector('#intro-form');
    if (introForm) {
      introForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {};
        INTRO_FIELDS.forEach(f => {
          const el = container.querySelector(`#intro-${f.key}`);
          body[f.key] = el ? el.value.trim() : '';
        });
        const visibleEl = container.querySelector('#intro-visible');
        body.visible = visibleEl ? visibleEl.checked : true;

        const btn = introForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const data = await Auth.api('/api/me/intro', { method: 'PUT', body });
          Object.assign(state, data);
          Auth.me = data;
          paint();
          showNotification(data.message || 'Profile saved!', 'success');
        } catch (err) {
          showNotification(err.message || 'Could not save your intro.', 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    }

    // Staff form
    const staffForm = container.querySelector('#staff-form');
    if (staffForm) {
      staffForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const bioEl = container.querySelector('#staff-bio');
        const socials = {};
        Object.keys(SOCIALS).forEach(key => {
          const el = container.querySelector(`#social-${key}`);
          socials[key] = el ? el.value.trim() : '';
        });
        const body = {
          bio: bioEl ? bioEl.value : '',
          socials
        };
        const btn = staffForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const data = await Auth.api('/api/me/staff-profile', { method: 'PUT', body });
          Object.assign(state, data);
          Auth.me = data;
          paint();
          showNotification(data.message || 'Staff profile saved!', 'success');
        } catch (err) {
          showNotification(err.message || 'Could not save your staff profile.', 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    }

    // My Availability — Timezone (saved independently from AFK)
    const timezoneForm = container.querySelector('#timezone-form');
    if (timezoneForm) {
      timezoneForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tzEl = container.querySelector('#my-timezone');
        const timezone = tzEl ? tzEl.value.trim() : '';
        const btn = timezoneForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const res = await Auth.api('/api/me/timezone', { method: 'PUT', body: { timezone } });
          const newTz = res && res.timezone ? res.timezone : null;
          const applyTz = (obj) => { if (obj) obj.timezone = newTz; };
          applyTz(state.card);
          applyTz(state.user);
          if (Auth.me) { applyTz(Auth.me.card); applyTz(Auth.me.user); }
          // Keep any unsaved text in the separate AFK form.
          const afkEl = container.querySelector('#my-afk');
          const pendingAfk = afkEl ? afkEl.value : null;
          paint();
          if (pendingAfk !== null) {
            const newAfkEl = container.querySelector('#my-afk');
            if (newAfkEl) newAfkEl.value = pendingAfk;
          }
          showNotification((res && res.message) || (newTz ? 'Timezone saved!' : 'Timezone cleared.'), 'success');
        } catch (err) {
          showNotification(err.message || 'Could not save your timezone.', 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    }

    // My Availability — AFK status (saved independently from timezone)
    const afkForm = container.querySelector('#afk-form');
    if (afkForm) {
      afkForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const afkEl = container.querySelector('#my-afk');
        const afk_reason = afkEl ? afkEl.value.trim() : '';
        const btn = afkForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const res = await Auth.api('/api/me/afk', { method: 'PUT', body: { afk_reason } });
          const newAfk = res && res.afk_reason ? res.afk_reason : null;
          const applyAfk = (obj) => { if (obj) obj.afk_reason = newAfk; };
          applyAfk(state.card);
          applyAfk(state.user);
          if (Auth.me) { applyAfk(Auth.me.card); applyAfk(Auth.me.user); }
          // Keep any unsaved text in the separate Timezone form.
          const tzEl = container.querySelector('#my-timezone');
          const pendingTz = tzEl ? tzEl.value : null;
          paint();
          if (pendingTz !== null) {
            const newTzEl = container.querySelector('#my-timezone');
            if (newTzEl) newTzEl.value = pendingTz;
          }
          if (res && res.nickname_updated === false) {
            showNotification((res.message || 'AFK status updated.') + " Your nickname couldn't be changed (the bot may lack permission, or you're the server owner).", 'info');
          } else {
            showNotification((res && res.message) || (newAfk ? 'AFK status saved!' : 'AFK status cleared!'), 'success');
          }
        } catch (err) {
          showNotification('AFK save failed: ' + (err.message || 'unknown error'), 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    }

    // Owner settings form
    const ownerForm = container.querySelector('#owner-settings-form');
    if (ownerForm) {
      const settings = (state.ownerSettings && state.ownerSettings.settings) || {};
      const memberSelect = container.querySelector('#member-card-channel');
      const staffSelect = container.querySelector('#staff-card-channel');
      if (memberSelect) {
        memberSelect.value = settings.member_card_channel ? String(settings.member_card_channel) : '';
        syncSearchSelect(memberSelect);
      }
      if (staffSelect) {
        staffSelect.value = settings.staff_card_channel ? String(settings.staff_card_channel) : '';
        syncSearchSelect(staffSelect);
      }

      ownerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {
          member_card_channel: memberSelect && memberSelect.value ? memberSelect.value : null,
          staff_card_channel: staffSelect && staffSelect.value ? staffSelect.value : null,
          share_cooldown_seconds: Number(container.querySelector('#share-cooldown').value || 0),
        };
        const btn = ownerForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const data = await Auth.api('/api/owner/settings', { method: 'PUT', body });
          state.ownerSettings.settings = data.settings;
          paint();
          showNotification(data.message || 'Settings saved!', 'success');
        } catch (err) {
          showNotification(err.message || 'Could not save settings.', 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    }
  }

  paint();

  // Load owner settings/channels lazily for the owner.
  if (state.user && state.user.is_owner) {
    try {
      const data = await Auth.api('/api/owner/settings');
      state.ownerSettings = data;
      // Only repaint if the owner settings section is still on screen.
      if (container.querySelector('#owner-settings')) paint();
    } catch (e) {
      console.error('Could not load owner settings:', e);
    }
  }
}

// -- PHASE 2: EVENTS · GIVEAWAYS · LEADERBOARDS · REVIEWS ----

const DISCORD_INVITE = 'https://discord.gg/E4GCWzWthx';

function pageHeaderHTML(eyebrow, title, subtitle) {
  return `
    <div class="section-header">
      <span class="section-eyebrow">${esc(eyebrow)}</span>
      <h2 class="section-title">${esc(title)}</h2>
      <p class="section-subtitle">${esc(subtitle)}</p>
    </div>`;
}

// ---- EVENTS ------------------------------------------------

function eventCardHTML(ev) {
  const bucket = ev.bucket || 'upcoming';
  const isLive = bucket === 'live';
  const isPast = bucket === 'past';
  const canceled = (ev.status || 'scheduled') === 'canceled';

  let statusLabel = 'Upcoming';
  let statusClass = 'upcoming';
  if (canceled) { statusLabel = 'Canceled'; statusClass = 'canceled'; }
  else if (isPast) { statusLabel = 'Ended'; statusClass = 'ended'; }
  else if (isLive) { statusLabel = 'Live now'; statusClass = 'live'; }

  const start = toDate(ev.start_time);
  const startMs = start ? start.getTime() : NaN;
  const dateBadge = start ? `
    <div class="event-date-badge${isPast ? ' is-past' : ''}">
      <span class="event-date-month">${esc(start.toLocaleDateString(undefined, { month: 'short' }))}</span>
      <span class="event-date-day">${esc(String(start.getDate()))}</span>
    </div>` : '';

  let countdownHTML = '';
  if (!isPast && isLive) {
    countdownHTML = `<span class="event-countdown is-live"><span class="live-dot"></span> Happening now</span>`;
  } else if (!isPast && isFinite(startMs)) {
    const text = fmtCountdown(startMs, { prefix: 'Starts in ', past: 'Starting now' });
    countdownHTML = `<span class="event-countdown"><i class="bi bi-hourglass-split"></i> <span data-countdown-to="${startMs}" data-prefix="Starts in " data-past="Starting now">${esc(text)}</span></span>`;
  }

  const locIcon = ev.entity_type === 'voice' ? 'bi-mic' : ev.entity_type === 'stage' ? 'bi-broadcast' : 'bi-geo-alt';
  const interested = Number(ev.interested_count || 0);
  const cover = ev.cover_image
    ? `<div class="event-cover"><img src="${esc(secureUrl(ev.cover_image))}" alt="" loading="lazy"></div>`
    : '';

  return `
    <article class="event-card card${isLive ? ' is-live' : ''}${isPast ? ' is-past' : ''}${canceled ? ' is-canceled' : ''}">
      ${cover}
      <div class="event-card-body">
        <div class="event-card-top">
          ${dateBadge}
          <div class="event-heading">
            <div class="event-tags">
              <span class="event-status status-${statusClass}">${statusClass === 'live' ? '<span class="live-dot"></span>' : ''}${esc(statusLabel)}</span>
              ${countdownHTML}
            </div>
            <h3 class="event-title">${esc(ev.name || 'Event')}</h3>
          </div>
        </div>
        ${ev.description ? `<p class="event-desc">${fmtDiscordText(ev.description)}</p>` : ''}
        <div class="event-meta">
          <span class="event-meta-item"><i class="bi bi-clock"></i> ${esc(fmtTimeRange(ev.start_time, ev.end_time))}</span>
          ${ev.location ? `<span class="event-meta-item"><i class="bi ${locIcon}"></i> ${esc(ev.location)}</span>` : ''}
          ${interested > 0 ? `<span class="event-meta-item"><i class="bi bi-people"></i> ${interested.toLocaleString()} interested</span>` : ''}
        </div>
        <div class="event-footer">
          ${ev.creator
      ? `<span class="event-creator"><span class="event-creator-label">Hosted by</span>${userPillHTML(ev.creator)}</span>`
      : '<span></span>'}
          ${ev.url
      ? `<a href="${esc(secureUrl(ev.url))}" target="_blank" rel="noreferrer" class="btn btn-ghost btn-sm"><i class="bi bi-discord"></i> View on Discord</a>`
      : ''}
        </div>
      </div>
    </article>`;
}

async function renderEvents(container) {
  container.innerHTML = `
    <div class="page-section community-page">
      ${pageHeaderHTML(
    "What's Happening",
    'Area 69 Events',
    "Movie nights, game sessions and community hangouts. Events are hosted on our Discord server - here's what's live, what's next, and what you missed."
  )}
      <div id="events-body">${loadingPanelHTML('Loading events...')}</div>
    </div>`;
  const body = container.querySelector('#events-body');

  let data;
  try {
    data = await ApiService.getScheduledEvents();
  } catch (err) {
    if (!container.isConnected) return;
    body.innerHTML = errorPanelHTML('Could not load events', err.message, 'events-retry');
    const retry = body.querySelector('#events-retry');
    if (retry) retry.addEventListener('click', () => renderEvents(container));
    return;
  }
  if (!container.isConnected) return;

  const live = Array.isArray(data.live) ? data.live : [];
  const upcoming = Array.isArray(data.upcoming) ? data.upcoming : [];
  const past = Array.isArray(data.past) ? data.past : [];

  if (!live.length && !upcoming.length && !past.length) {
    body.innerHTML = `
      <div class="card state-panel">
        <div class="state-icon"><i class="bi bi-calendar-plus"></i></div>
        <h3>No events scheduled yet</h3>
        <p>Nothing is on the calendar right now. Events created on the Area 69 Discord server show up here automatically, so keep an eye on the events channel to catch the next one.</p>
        <div class="state-actions">
          <a href="${DISCORD_INVITE}" target="_blank" rel="noreferrer" class="btn btn-primary btn-sm"><i class="bi bi-discord"></i> Join Discord</a>
          <button type="button" class="btn btn-ghost btn-sm" id="events-refresh"><i class="bi bi-arrow-repeat"></i> Refresh</button>
        </div>
      </div>`;
    const refresh = body.querySelector('#events-refresh');
    if (refresh) refresh.addEventListener('click', () => renderEvents(container));
    return;
  }

  const sectionHTML = (key, icon, title, items, emptyHTML = '') => {
    const count = items.length;
    return `
      <section class="community-section community-section-${key}">
        <div class="community-section-head">
          <h3>${key === 'live' ? '<span class="live-dot"></span>' : `<i class="bi ${icon}"></i>`} ${esc(title)}</h3>
          ${count ? `<span class="community-section-count">${count} event${count === 1 ? '' : 's'}</span>` : ''}
        </div>
        ${count ? `<div class="events-grid">${items.map(eventCardHTML).join('')}</div>` : emptyHTML}
      </section>`;
  };

  let html = '';
  if (live.length) html += sectionHTML('live', 'bi-broadcast', 'Live Now', live);
  html += sectionHTML(
    'upcoming', 'bi-calendar-event', 'Upcoming', upcoming,
    `<div class="card inline-empty"><i class="bi bi-calendar-x"></i><span>No upcoming events right now. New ones show up here as soon as they're scheduled on Discord.</span></div>`
  );
  html += sectionHTML('past', 'bi-clock-history', 'Past Events', past,
    `<div class="card inline-empty"><i class="bi bi-clock"></i><span>No past events yet. Finished events are saved here automatically.</span></div>`
  );
  html += `<p class="community-footnote"><i class="bi bi-info-circle"></i> Events are managed on Discord. Times are shown in your local timezone, and past events stay here after they finish.</p>`;
  body.innerHTML = html;

  tickCountdowns(body);
  addPageTimer(() => tickCountdowns(body), 1000);
}

// ---- DELETE REVIEW/SUGGESTION -----------------------------------

async function deleteReview(reviewId) {
  if (!(await showConfirm('Are you sure you want to delete your review?'))) return;
  try {
    const res = await Auth.api(`/api/feedback/review`, {
      method: 'DELETE',
    });
    if (res && res.ok) {
      showNotification('Review deleted.', 'success');
      renderReviews(document.getElementById('app').querySelector('.page.active'));
    }
  } catch (e) {
    showNotification(e.message || 'Could not delete review.', 'error');
  }
}

async function deleteSuggestion(suggestionId) {
  if (!(await showConfirm('Are you sure you want to delete your suggestion?'))) return;
  try {
    const res = await Auth.api(`/api/feedback/suggestion`, {
      method: 'DELETE',
    });
    if (res && res.ok) {
      showNotification('Suggestion deleted.', 'success');
      renderReviews(document.getElementById('app').querySelector('.page.active'));
    }
  } catch (e) {
    showNotification(e.message || 'Could not delete suggestion.', 'error');
  }
}

// ---- REVIEWS -----------------------------------------------

function reviewCardHTML(rv) {
  const u = rv.user || {};
  const canLink = !!Auth.user && u.in_server === true && /^\d+$/.test(String(u.id || ''));
  const nameHTML = canLink
    ? `<a href="/member/${esc(u.id)}" class="review-author-name" data-link>${esc(userDisplayName(u))}</a>`
    : `<span class="review-author-name">${esc(userDisplayName(u))}</span>`;
  const tag = u.in_server === true
    ? `<span class="review-member-tag"><i class="bi bi-patch-check-fill"></i> Member</span>`
    : (u.known === false ? '' : `<span class="review-member-tag is-former">Former member</span>`);
  const username = u.username ? `@${esc(u.username)}` : '';
  const isOwner = !!Auth.user && String(u.id) === String(Auth.user.id);
  const deleteBtn = isOwner ? `
    <button type="button" class="btn btn-ghost btn-sm" onclick="deleteReview('${esc(rv.id)}')" title="Delete your review">
      <i class="bi bi-trash"></i>
    </button>
  ` : '';
  return `
    <article class="review-card card">
      <div class="review-card-head">
        ${starsHTML(rv.rating, { size: 'stars-md' })}
        <span class="review-rating-num">${Number(rv.rating || 0).toFixed(1)}</span>
        ${deleteBtn}
      </div>
      <p class="review-text">${fmtDiscordText(rv.review)}</p>
      <div class="review-card-foot">
        <div class="review-author">
          <img src="${esc(userAvatarUrl(u))}" alt="" class="review-avatar" loading="lazy">
          <div class="review-author-info">
            ${nameHTML}
            <span class="review-author-meta">${username}${username && tag ? ' · ' : ''}${tag}</span>
          </div>
        </div>
        <span class="review-date" title="${esc(rv.timestamp || '')}"><i class="bi bi-clock"></i> ${esc(fmtDate(rv.timestamp))}</span>
      </div>
    </article>`;
}

async function renderReviews(container) {
  container.innerHTML = `
    <div class="page-section community-page">
      ${pageHeaderHTML(
    'Honest Feedback',
    'Community Reviews',
    "Real ratings and honest words from the people who actually hang out in Area 69."
  )}
      <div id="reviews-body">${loadingPanelHTML('Loading reviews...')}</div>
    </div>`;
  const body = container.querySelector('#reviews-body');

  let data;
  try {
    data = await ApiService.getReviews();
  } catch (err) {
    if (!container.isConnected) return;
    body.innerHTML = errorPanelHTML('Could not load reviews', err.message, 'reviews-retry');
    const retry = body.querySelector('#reviews-retry');
    if (retry) retry.addEventListener('click', () => renderReviews(container));
    return;
  }
  if (!container.isConnected) return;

  const summary = data.summary || {};
  const reviews = Array.isArray(data.reviews) ? data.reviews : [];
  const distribution = summary.distribution || {};
  const total = Number(summary.count || reviews.length || 0);
  const channel = data.review_channel || null;
  const channelBold = channel && channel.name ? `<strong>#${esc(channel.name)}</strong>` : 'the review channel';

  if (!total) {
    body.innerHTML = `
      <div class="card state-panel">
        <div class="state-icon"><i class="bi bi-chat-heart"></i></div>
        <h3>No reviews yet</h3>
        <p>Be the first to share your thoughts! Head to ${channelBold} on Discord and use <code>/review</code>.</p>
        <div class="state-actions">
          <a href="${DISCORD_INVITE}" target="_blank" rel="noreferrer" class="btn btn-primary btn-sm"><i class="bi bi-discord"></i> Open Discord</a>
        </div>
      </div>`;
    return;
  }

  // Star counts: prefer the server aggregate, fall back to counting locally.
  const localCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  reviews.forEach(rv => {
    const s = Math.min(5, Math.max(1, Math.round(Number(rv.rating) || 0)));
    localCounts[s] += 1;
  });
  const statCount = (star) => {
    const raw = distribution[String(star)];
    return raw === undefined || raw === null ? localCounts[star] : Number(raw) || 0;
  };
  let avg = Number(summary.average);
  if (!isFinite(avg) || avg <= 0) {
    avg = reviews.length ? reviews.reduce((sum, rv) => sum + (Number(rv.rating) || 0), 0) / reviews.length : 0;
  }

  const distHTML = [5, 4, 3, 2, 1].map(star => {
    const count = statCount(star);
    const pct = total ? Math.round((count / total) * 100) : 0;
    return `
      <div class="review-dist-row">
        <span class="review-dist-star">${star} <i class="bi bi-star-fill"></i></span>
        <span class="review-dist-bar"><span style="width:${count ? Math.max(pct, 2) : 0}%"></span></span>
        <span class="review-dist-count">${count}</span>
      </div>`;
  }).join('');

  const chips = [`<button type="button" class="filter-chip active" data-star="0">All <span>${total}</span></button>`]
    .concat([5, 4, 3, 2, 1].filter(s => statCount(s) > 0).map(s =>
      `<button type="button" class="filter-chip" data-star="${s}">${s} <i class="bi bi-star-fill"></i> <span>${statCount(s)}</span></button>`
    )).join('');

  body.innerHTML = `
    <section class="reviews-summary card">
      <div class="reviews-score">
        <span class="reviews-score-eyebrow">Member Rating</span>
        <div class="reviews-score-value">${avg.toFixed(1)}<span>/ 5</span></div>
        ${starsHTML(avg, { size: 'stars-lg', label: `Average rating ${avg.toFixed(1)} out of 5` })}
        <span class="reviews-score-count">Based on ${total.toLocaleString()} review${total === 1 ? '' : 's'}</span>
      </div>
      <div class="reviews-dist" aria-label="Rating breakdown">${distHTML}</div>
    </section>

    <div class="reviews-toolbar">
      <div class="filter-chips" id="review-filters" role="group" aria-label="Filter reviews by rating">${chips}</div>
      <span class="reviews-shown" id="reviews-shown"></span>
    </div>
    <div class="reviews-grid" id="reviews-grid"></div>
    <div class="reviews-more-wrap">
      <button type="button" class="btn btn-ghost btn-sm" id="reviews-more" hidden><i class="bi bi-chevron-down"></i> Show more reviews</button>
    </div>

    <div id="reviews-feedback-wrap"></div>
  `;

  const grid = body.querySelector('#reviews-grid');
  const filtersEl = body.querySelector('#review-filters');
  const moreBtn = body.querySelector('#reviews-more');
  const shownEl = body.querySelector('#reviews-shown');
  const PAGE_SIZE = 8;
  let activeStar = 0;
  let visibleCount = PAGE_SIZE;

  function paintReviews() {
    const filtered = activeStar
      ? reviews.filter(rv => Math.min(5, Math.max(1, Math.round(Number(rv.rating) || 0))) === activeStar)
      : reviews;
    const shown = filtered.slice(0, visibleCount);
    if (shown.length) {
      grid.innerHTML = shown.map(reviewCardHTML).join('');
    } else {
      grid.innerHTML = `
        <div class="card inline-empty" style="grid-column:1/-1;">
          <i class="bi bi-star"></i>
          <span>No ${activeStar}-star reviews yet.</span>
        </div>`;
    }
    shownEl.textContent = `${shown.length} of ${filtered.length} review${filtered.length === 1 ? '' : 's'}`;
    const remaining = filtered.length - shown.length;
    if (remaining > 0) {
      moreBtn.hidden = false;
      moreBtn.innerHTML = `<i class="bi bi-chevron-down"></i> Show ${Math.min(remaining, PAGE_SIZE)} more (${remaining} left)`;
    } else {
      moreBtn.hidden = true;
    }
  }

  filtersEl.addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    activeStar = Number(chip.dataset.star) || 0;
    visibleCount = PAGE_SIZE;
    filtersEl.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('active', c === chip));
    paintReviews();
  });
  moreBtn.addEventListener('click', () => {
    visibleCount += PAGE_SIZE;
    paintReviews();
  });

  paintReviews();

  // ---- Review / Suggestion web forms (Phase 4) ---------------------------

  const feedbackWrap = body.querySelector('#reviews-feedback-wrap');
  if (!feedbackWrap) return;

  async function loadFeedback() {
    if (!Auth.token) {
      feedbackWrap.innerHTML = feedbackGuestHTML();
      return;
    }
    let data;
    try {
      data = await Auth.api('/api/feedback/me');
    } catch (err) {
      feedbackWrap.innerHTML = `<div class="card mod-empty"><i class="bi bi-exclamation-triangle"></i><p>Could not load review/suggestion forms: ${esc(err.message || 'try again.')}</p></div>`;
      return;
    }
    feedbackWrap.innerHTML = feedbackFormsHTML(data);
    bindFeedbackEvents(data);
  }

  function feedbackGuestHTML() {
    return `
      <div class="card review-cta feedback-guest">
        <div class="review-cta-icon"><i class="bi bi-chat-heart"></i></div>
        <div class="review-cta-body">
          <h3>Want to leave a review?</h3>
          <p>Head to ${channelBold} on Discord and use <code>/review</code>. Changed your mind? Run it again - your newest review replaces your old one.</p>
        </div>
        <a href="${loginUrl()}" class="btn btn-ghost btn-sm"><i class="bi bi-discord"></i> Open Discord</a>
      </div>`;
  }

  function feedbackFormsHTML(data) {
    const review = data.review || null;
    const suggestion = data.suggestion || null;
    const limits = data.limits || {};
    const maxText = limits.text || 1000;
    const minRating = limits.min_rating !== undefined ? limits.min_rating : 0.0;
    const maxRating = limits.max_rating !== undefined ? limits.max_rating : 5.0;
    const reviewEnabled = data.enabled && data.enabled.review;
    const suggestionEnabled = data.enabled && data.enabled.suggestion;
    const reviewChannel = data.review_channel || null;
    const suggestionChannel = data.suggestion_channel || null;

    return `
      <div class="feedback-forms">
        ${reviewEnabled && reviewChannel
        ? `
          <section class="card feedback-card">
            <div class="feedback-card-head">
              <h3><i class="bi bi-chat-heart"></i> ${review ? 'Edit Your Review' : 'Write a Review'}</h3>
              <span class="feedback-channel">Posts to #${esc(reviewChannel.name || 'review channel')}</span>
            </div>
            <form id="feedback-review-form" class="feedback-form" novalidate>
              <div class="field">
                <label for="feedback-rating"><i class="bi bi-star"></i> Rating</label>
                <div class="rating-picker" id="feedback-rating-picker" data-min="${minRating}" data-max="${maxRating}">
                  ${[5, 4, 3, 2, 1].map(r => `<button type="button" class="rating-star${review && Math.round(review.rating) === r ? ' active' : ''}" data-rating="${r}">${r}<i class="bi bi-star-fill"></i></button>`).join('')}
                  <input type="hidden" id="feedback-rating-input" name="rating" value="${review ? review.rating : ''}">
                </div>
                <span class="field-hint">Select ${minRating} to ${maxRating} stars.</span>
              </div>
              <div class="field wide">
                <label for="feedback-review-text"><i class="bi bi-chat-left-text"></i> Review</label>
                <textarea id="feedback-review-text" rows="4" maxlength="${maxText}" placeholder="What do you think about Area 69?">${review ? esc(review.review || '') : ''}</textarea>
                <span class="field-hint feedback-char-count">${(review ? review.review || '' : '').length} / ${maxText}</span>
              </div>
              <div class="form-actions feedback-review-actions">
                <button type="submit" class="btn btn-primary btn-sm"><i class="${review ? 'bi bi-pencil' : 'bi bi-chat-heart'}"></i> ${review ? 'Update Review' : 'Submit Review'}</button>
                ${review ? `<button type="button" class="btn btn-ghost btn-sm" id="feedback-review-delete"><i class="bi bi-trash"></i> Remove</button>` : ''}
              </div>
              <div class="feedback-result" id="feedback-review-result" hidden></div>
            </form>
          </section>`
        : ''
      }
        ${suggestionEnabled && suggestionChannel
        ? `
          <section class="card feedback-card">
            <div class="feedback-card-head">
              <h3><i class="bi bi-lightbulb"></i> ${suggestion ? 'Edit Your Suggestion' : 'Submit a Suggestion'}</h3>
              <span class="feedback-channel">Posts to #${esc(suggestionChannel.name || 'suggestion channel')}</span>
            </div>
            <form id="feedback-suggestion-form" class="feedback-form" novalidate>
              <div class="field wide">
                <label for="feedback-suggestion-text"><i class="bi bi-chat-left-text"></i> Suggestion</label>
                <textarea id="feedback-suggestion-text" rows="4" maxlength="${maxText}" placeholder="How can we improve Area 69?">${suggestion ? esc(suggestion.suggestion || '') : ''}</textarea>
                <span class="field-hint feedback-char-count">${(suggestion ? suggestion.suggestion || '' : '').length} / ${maxText}</span>
              </div>
              <div class="form-actions feedback-suggestion-actions">
                <button type="submit" class="btn btn-primary btn-sm"><i class="${suggestion ? 'bi bi-pencil' : 'bi bi-lightbulb'}"></i> ${suggestion ? 'Update Suggestion' : 'Submit Suggestion'}</button>
                ${suggestion ? `<button type="button" class="btn btn-ghost btn-sm" id="feedback-suggestion-delete"><i class="bi bi-trash"></i> Remove</button>` : ''}
              </div>
              <div class="feedback-result" id="feedback-suggestion-result" hidden></div>
            </form>
          </section>`
        : ''
      }
        ${!reviewEnabled && !suggestionEnabled
        ? '<div class="card feedback-empty"><i class="bi bi-inboxes"></i><p>Reviews and suggestions are not open on the website right now. Ask an owner to configure the review and suggestion channels in the Owner Panel.</p></div>'
        : ''
      }
      </div>`;
  }

  function bindFeedbackEvents(data) {
    const limits = data.limits || {};
    const maxText = limits.text || 1000;
    const minRating = limits.min_rating !== undefined ? limits.min_rating : 0.0;
    const maxRating = limits.max_rating !== undefined ? limits.max_rating : 5.0;
    const reviewForm = document.getElementById('feedback-review-form');
    if (reviewForm) {
      const ratingPicker = reviewForm.querySelector('#feedback-rating-picker');
      const ratingInput = reviewForm.querySelector('#feedback-rating-input');
      const stars = ratingPicker.querySelectorAll('.rating-star');
      let selectedRating = Number(ratingInput.value) || 0;
      function updateStars() {
        stars.forEach(star => {
          const r = Number(star.dataset.rating);
          star.classList.toggle('active', r <= selectedRating && selectedRating > 0);
        });
      }
      stars.forEach(star => {
        star.addEventListener('click', () => {
          const r = Number(star.dataset.rating);
          selectedRating = r;
          ratingInput.value = String(r);
          updateStars();
        });
      });
      updateStars();

      const textEl = reviewForm.querySelector('#feedback-review-text');
      const countEl = reviewForm.querySelector('.feedback-char-count');
      textEl.addEventListener('input', () => {
        countEl.textContent = `${textEl.value.length} / ${maxText}`;
      });

      reviewForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const rating = Number(ratingInput.value);
        if (!rating || rating < minRating || rating > maxRating) { showNotification('Select a rating first.', 'error'); return; }
        const review = textEl.value;
        if (!review.trim()) { showNotification('Write your review first.', 'error'); return; }
        const btn = reviewForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const result = await Auth.api('/api/feedback/review', { method: 'PUT', body: { rating, review } });
          showNotification(result.message || 'Review saved!', 'success');
          renderReviews(container);
        } catch (err) { showNotification(err.message || 'Could not save review.', 'error'); }
        finally { btn.disabled = false; btn.innerHTML = original; }
      });

      const delBtn = reviewForm.querySelector('#feedback-review-delete');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (!(await showConfirm('Remove your review? This deletes it from the website and Discord.'))) return;
          try {
            const res = await Auth.api(`/api/feedback/review`, {
              method: 'DELETE',
            });
            if (res && res.ok) {
              showNotification('Review deleted.', 'success');
              renderReviews(container);
            }
          } catch (err) {
            showNotification(err.message || 'Could not remove review.', 'error');
          }
        });
      }
    }

    const suggestionForm = document.getElementById('feedback-suggestion-form');
    if (suggestionForm) {
      const textEl = suggestionForm.querySelector('#feedback-suggestion-text');
      const countEl = suggestionForm.querySelector('.feedback-char-count');
      textEl.addEventListener('input', () => {
        countEl.textContent = `${textEl.value.length} / ${maxText}`;
      });

      suggestionForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const suggestion = textEl.value;
        if (!suggestion.trim()) { showNotification('Write your suggestion first.', 'error'); return; }
        const btn = suggestionForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const result = await Auth.api('/api/feedback/suggestion', { method: 'PUT', body: { suggestion } });
          showNotification(result.message || 'Suggestion saved!', 'success');
          renderReviews(container);
        } catch (err) { showNotification(err.message || 'Could not save suggestion.', 'error'); }
        finally { btn.disabled = false; btn.innerHTML = original; }
      });

      const delBtn = suggestionForm.querySelector('#feedback-suggestion-delete');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (!(await showConfirm('Remove your suggestion? This deletes it from the website and Discord.'))) return;
          try {
            const res = await Auth.api(`/api/feedback/suggestion`, {
              method: 'DELETE',
            });
            if (res && res.ok) {
              showNotification('Suggestion deleted.', 'success');
              renderReviews(container);
            }
          } catch (err) {
            showNotification(err.message || 'Could not remove suggestion.', 'error');
          }
        });
      }
    }
  }

  loadFeedback();
}

// ---- LEADERBOARDS ------------------------------------------

const BOARD_ICONS = {
  daily: 'bi-sun',
  weekly: 'bi-calendar-week',
  monthly: 'bi-calendar-month',
  all_time: 'bi-trophy',
};

const BOARD_TAB_LABELS = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  all_time: 'All-Time',
};

function podiumCardHTML(entry, board) {
  const u = entry.user || {};
  const rank = Number(entry.rank) || 1;
  const color = safeColor(u.color);
  const sub = userSubline(u);
  return `
    <a href="/member/${esc(u.id || '')}" class="lb-podium lb-podium-${rank}" data-link style="--rank-color:${color};">
      <div class="lb-podium-rank"><i class="bi ${rank === 1 ? 'bi-trophy-fill' : 'bi-award-fill'}"></i> #${rank}</div>
      <span class="lb-podium-avatar-wrap">
        <img src="${esc(userAvatarUrl(u))}" alt="" class="lb-podium-avatar" loading="lazy">
      </span>
      <div class="lb-podium-name">${esc(userDisplayName(u))}</div>
      ${sub ? `<div class="lb-podium-sub">${esc(sub)}</div>` : ''}
      <div class="lb-podium-value">${Number(entry.value || 0).toLocaleString()} <span>${esc(unitLabel(board.unit, entry.value))}</span></div>
    </a>`;
}

function boardRowHTML(entry, board, topValue) {
  const u = entry.user || {};
  const value = Number(entry.value || 0);
  const pct = Math.max(3, Math.round((value / (topValue || 1)) * 100));
  const sub = userSubline(u);
  const color = safeColor(u.color);
  return `
    <a href="/member/${esc(u.id || '')}" class="lb-row" data-link style="--rank-color:${color};">
      <span class="lb-rank">#${Number(entry.rank) || 0}</span>
      <img src="${esc(userAvatarUrl(u))}" alt="" class="lb-row-avatar" loading="lazy">
      <div class="lb-row-user">
        <span class="lb-row-name">${esc(userDisplayName(u))}</span>
        <span class="lb-row-sub">${esc(sub)}</span>
      </div>
      <div class="lb-row-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
      <div class="lb-row-value">${value.toLocaleString()} <span>${esc(unitLabel(board.unit, value))}</span></div>
    </a>`;
}

function boardPanelHTML(board) {
  const entries = Array.isArray(board.entries) ? board.entries : [];
  const participants = Number(board.participants || 0);
  const participantLabel = `member${participants === 1 ? '' : 's'} active`;

  let metaHTML = '';
  if (board.label) {
    metaHTML += `<span class="lb-meta-pill"><i class="bi bi-calendar3"></i> ${esc(board.label)}</span>`;
  }
  if (board.total !== null && board.total !== undefined) {
    metaHTML += `<span class="lb-meta-pill"><i class="bi bi-chat-dots"></i> ${Number(board.total || 0).toLocaleString()} total messages</span>`;
  }
  metaHTML += `<span class="lb-meta-pill"><i class="bi bi-people"></i> ${participants.toLocaleString()} ${esc(participantLabel)}</span>`;

  let contentHTML = '';
  if (!entries.length) {
    contentHTML = `
      <div class="card inline-empty lb-empty">
        <i class="bi bi-bar-chart"></i>
        <span>No messages recorded for this period yet. Start chatting in Discord and you could be the first name on the board!</span>
      </div>`;
  } else {
    const podium = entries.slice(0, 3);
    const rest = entries.slice(3);
    const topValue = Math.max(...entries.map(e => Number(e.value) || 0), 1);
    contentHTML = `
      <div class="lb-podium-grid lb-podium-count-${podium.length}">
        ${podium.map(e => podiumCardHTML(e, board)).join('')}
      </div>
      ${rest.length ? `<div class="lb-rows">${rest.map(e => boardRowHTML(e, board, topValue)).join('')}</div>` : ''}`;
  }

  return `
    <div class="lb-board-head">
      <div class="lb-board-title">
        <h3><i class="bi ${BOARD_ICONS[board.key] || 'bi-bar-chart'}"></i> ${esc(board.title || 'Leaderboard')}</h3>
        <p>${esc(board.description || '')}</p>
      </div>
      <div class="lb-board-meta">${metaHTML}</div>
    </div>
    ${contentHTML}`;
}

async function renderLeaderboards(container) {
  container.innerHTML = `
    <div class="page-section community-page">
      ${pageHeaderHTML(
    'Hall of Fame',
    'Leaderboards',
    "The most active members of Area 69. Daily, weekly and monthly boards reset at midnight Nepal time (NPT, UTC+5:45)."
  )}
      <div id="lb-body">${loadingPanelHTML('Loading leaderboards...')}</div>
    </div>`;
  const body = container.querySelector('#lb-body');

  let data;
  try {
    data = await ApiService.getLeaderboards();
  } catch (err) {
    if (!container.isConnected) return;
    body.innerHTML = errorPanelHTML('Could not load leaderboards', err.message, 'lb-retry');
    const retry = body.querySelector('#lb-retry');
    if (retry) retry.addEventListener('click', () => renderLeaderboards(container));
    return;
  }
  if (!container.isConnected) return;

  const boards = Array.isArray(data.boards) ? data.boards : [];
  if (!boards.length) {
    body.innerHTML = `
      <div class="card state-panel">
        <div class="state-icon"><i class="bi bi-bar-chart"></i></div>
        <h3>No leaderboards yet</h3>
        <p>Leaderboards will appear here once members start chatting on the Area 69 Discord server.</p>
      </div>`;
    return;
  }

  const initialKey = boards.some(b => b.key === 'daily') ? 'daily' : boards[0].key;
  body.innerHTML = `
    <div class="lb-tabs" role="tablist" aria-label="Leaderboard boards">
      ${boards.map(b => `
        <button type="button" role="tab" class="lb-tab${b.key === initialKey ? ' active' : ''}"
          id="lb-tab-${esc(b.key)}" data-board="${esc(b.key)}"
          aria-selected="${b.key === initialKey ? 'true' : 'false'}"
          aria-controls="lb-panel" tabindex="${b.key === initialKey ? '0' : '-1'}">
          <i class="bi ${BOARD_ICONS[b.key] || 'bi-bar-chart'}"></i>
          <span>${esc(BOARD_TAB_LABELS[b.key] || b.title || b.key)}</span>
        </button>`).join('')}
    </div>
    <section class="card lb-panel" id="lb-panel" role="tabpanel" aria-live="polite"></section>
    <p class="community-footnote"><i class="bi bi-clock-history"></i> Times use Nepal time (NPT, UTC+5:45). Boards update live as members chat on Discord.</p>
  `;

  const tabs = Array.from(body.querySelectorAll('.lb-tab'));
  const panel = body.querySelector('#lb-panel');

  function selectBoard(key) {
    const board = boards.find(b => b.key === key) || boards[0];
    tabs.forEach(t => {
      const active = t.dataset.board === board.key;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.tabIndex = active ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', `lb-tab-${board.key}`);
    panel.innerHTML = boardPanelHTML(board);
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => {
      selectBoard(tab.dataset.board);
      tab.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    });
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
      else if (e.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        next.focus();
        selectBoard(next.dataset.board);
        next.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      }
    });
  });

  selectBoard(initialKey);
}

// ---- GIVEAWAYS ---------------------------------------------

function luckBadgeHTML(role) {
  const c = safeColor(role && role.color);
  const mult = Number(role && role.multiplier) || 2;
  return `<span class="role-badge gw-luck-badge" style="background:${c}18; color:${c}; border:1px solid ${c}40;"><i class="bi bi-lightning-charge-fill"></i> ${esc(role && role.name || 'Role')} ×${mult} luck</span>`;
}

// Discord CDN attachment links carry a signed `ex` expiry timestamp. Skip
// requesting them once expired so past giveaways fall back cleanly without 404s.
function isExpiredSignedUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(url, location.href);
    const ex = u.searchParams.get('ex');
    if (!ex) return false;
    const ms = parseInt(ex, 16) * 1000;
    return Number.isFinite(ms) && ms > 0 && ms < Date.now();
  } catch (e) {
    return false;
  }
}

function giveawayCardHTML(gw) {
  const ended = !!gw.ended;
  const endMs = Number(gw.end_timestamp || 0) * 1000;
  const endIso = gw.end_time || (isFinite(endMs) && endMs > 0 ? new Date(endMs).toISOString() : null);

  const hasBanner = !!gw.image_url && !isExpiredSignedUrl(gw.image_url);
  const banner = hasBanner
    ? `<div class="gw-banner"><img src="${esc(secureUrl(gw.image_url))}" alt="" loading="lazy"></div>`
    : `<div class="gw-banner gw-banner-fallback${ended ? ' is-ended' : ''}"><i class="bi ${ended ? 'bi-trophy' : 'bi-gift-fill'}"></i></div>`;

  const statusPill = ended
    ? `<span class="gw-status gw-status-ended"><i class="bi bi-flag-fill"></i> Ended</span>`
    : `<span class="gw-status gw-status-active"><span class="live-dot"></span> Active</span>`;

  let countdownHTML;
  if (ended) {
    countdownHTML = `<span class="gw-countdown is-ended"><i class="bi bi-clock-history"></i> Ended ${esc(fmtDate(endIso))}</span>`;
  } else if (isFinite(endMs) && endMs > 0) {
    const text = fmtCountdown(endMs, { prefix: 'Ends in ', past: 'Ending now…' });
    countdownHTML = `<span class="gw-countdown"><i class="bi bi-hourglass-split"></i> <span data-countdown-to="${endMs}" data-prefix="Ends in " data-past="Ending now…">${esc(text)}</span></span>`;
  } else {
    countdownHTML = `<span class="gw-countdown"><i class="bi bi-hourglass-split"></i> Ending soon</span>`;
  }

  const hosts = Array.isArray(gw.hosts) ? gw.hosts : [];
  const winners = Array.isArray(gw.winners) ? gw.winners : [];
  const requiredRoles = Array.isArray(gw.required_roles) ? gw.required_roles : [];
  const luckRoles = Array.isArray(gw.luck_roles) ? gw.luck_roles : [];
  const entries = Number(gw.entries_count || 0);
  const winnersCount = Math.max(1, Number(gw.winners_count || 1));

  const reqHTML = requiredRoles.length
    ? `<div class="gw-req"><span class="gw-req-label"><i class="bi bi-shield-lock"></i> Required roles</span><div class="gw-req-list">${requiredRoles.map(r => roleBadgeHTML(r)).join('')}</div></div>`
    : '';
  const luckHTML = luckRoles.length
    ? `<div class="gw-req"><span class="gw-req-label"><i class="bi bi-lightning-charge-fill"></i> Luck boost</span><div class="gw-req-list">${luckRoles.map(luckBadgeHTML).join('')}</div></div>`
    : '';

  const winnersHTML = ended
    ? `<div class="gw-winners${winners.length ? '' : ' is-empty'}">
         <span class="gw-winners-title"><i class="bi bi-trophy-fill"></i> ${winners.length ? (winners.length === 1 ? 'Winner' : 'Winners') : 'No winners'}</span>
         <div class="gw-winners-list">
           ${winners.length
      ? winners.map(w => userPillHTML(w, { winner: true })).join('')
      : '<span class="gw-winners-empty">No valid entries were recorded for this giveaway.</span>'}
         </div>
       </div>`
    : '';

  const linkHref = gw.message_url ? esc(secureUrl(gw.message_url)) : '';
  const footerHTML = linkHref
    ? `<a href="${linkHref}" target="_blank" rel="noreferrer" class="btn ${ended ? 'btn-ghost' : 'btn-primary'} btn-sm gw-action"><i class="bi bi-discord"></i> ${ended ? 'View on Discord' : 'Enter on Discord'}</a>`
    : (!ended ? `<span class="gw-action-hint"><i class="bi bi-discord"></i> Open Discord to enter</span>` : '');

  return `
    <article class="gw-card card${ended ? ' is-ended' : ''}${!ended && endMs && endMs <= Date.now() ? ' is-expiring' : ''}">
      ${banner}
      <div class="gw-body">
        <div class="gw-topline">
          ${statusPill}
          ${countdownHTML}
        </div>
        <h3 class="gw-prize">${fmtDiscordText(gw.prize || 'Giveaway')}</h3>
        ${gw.description ? `<p class="gw-desc">${fmtDiscordText(gw.description)}</p>` : ''}
        ${endIso ? `<div class="gw-when"><i class="bi bi-alarm"></i> <span>${ended ? 'Ended' : 'Ends'} <strong>${esc(fmtDateTime(endIso))}</strong></span></div>` : ''}

        <div class="gw-stats">
          <div class="gw-stat">
            <i class="bi bi-people-fill"></i>
            <div><span class="gw-stat-value">${entries.toLocaleString()}</span><span class="gw-stat-label">${entries === 1 ? 'entry' : 'entries'}</span></div>
          </div>
          <div class="gw-stat">
            <i class="bi bi-trophy-fill"></i>
            <div><span class="gw-stat-value">${winnersCount}</span><span class="gw-stat-label">${winnersCount === 1 ? 'winner' : 'winners'}</span></div>
          </div>
        </div>

        ${reqHTML}
        ${luckHTML}
        ${winnersHTML}

        <div class="gw-hosts">
          <span class="gw-hosts-label">Hosted by</span>
          <div class="gw-hosts-list">
            ${hosts.length ? hosts.map(h => userPillHTML(h)).join('') : '<span class="user-chip is-unknown"><span class="user-chip-name">Area 69</span></span>'}
          </div>
        </div>

        ${footerHTML ? `<div class="gw-footer">${footerHTML}</div>` : ''}
      </div>
    </article>`;
}

async function renderGiveaways(container) {
  container.innerHTML = `
    <div class="page-section community-page">
      ${pageHeaderHTML(
    'Free Stuff',
    'Giveaways',
    "Win Nitro, roles and more just by being active in Area 69. Enter on Discord - the results show up here automatically."
  )}
      <div id="giveaways-body">${loadingPanelHTML('Loading giveaways...')}</div>
    </div>`;
  const body = container.querySelector('#giveaways-body');
  let expiryScheduled = false;
  let countdownTimer = null;

  function scheduleExpiryRefresh() {
    if (expiryScheduled) return;
    expiryScheduled = true;
    setTimeout(() => {
      expiryScheduled = false;
      if (!container.isConnected) return;
      load(true);
    }, 5000);
  }

  function paint(data) {
    // Page was left (or is being replaced) while the request was in flight.
    if (!container.isConnected || !body.isConnected) return;
    const active = Array.isArray(data.active) ? data.active : [];
    const ended = Array.isArray(data.ended) ? data.ended : [];

    if (!active.length && !ended.length) {
      body.innerHTML = `
        <div class="card state-panel">
          <div class="state-icon"><i class="bi bi-gift"></i></div>
          <h3>No giveaways yet</h3>
          <p>Nothing has been given away yet - don't miss the first one! Giveaways are hosted in Discord and appear here the moment they go live.</p>
          <div class="state-actions">
            <a href="${DISCORD_INVITE}" target="_blank" rel="noreferrer" class="btn btn-primary btn-sm"><i class="bi bi-discord"></i> Join Discord</a>
            <button type="button" class="btn btn-ghost btn-sm" id="giveaways-refresh"><i class="bi bi-arrow-repeat"></i> Refresh</button>
          </div>
        </div>`;
      const refresh = body.querySelector('#giveaways-refresh');
      if (refresh) refresh.addEventListener('click', () => load(false));
      return;
    }

    let html = '';
    if (active.length) {
      html += `
        <section class="community-section">
          <div class="community-section-head">
            <h3><span class="live-dot"></span> Active Giveaways</h3>
            <span class="community-section-count">${active.length} running</span>
          </div>
          <div class="gw-grid">${active.map(giveawayCardHTML).join('')}</div>
        </section>`;
    } else {
      html += `
        <section class="community-section">
          <div class="community-section-head">
            <h3><i class="bi bi-gift"></i> Active Giveaways</h3>
          </div>
          <div class="card inline-empty"><i class="bi bi-gift"></i><span>No giveaways are running right now. New ones are announced in Discord - join the server so you don't miss the next drop!</span></div>
        </section>`;
    }

    if (ended.length) {
      html += `
        <section class="community-section">
          <div class="community-section-head">
            <h3><i class="bi bi-clock-history"></i> Past Giveaways</h3>
            <span class="community-section-count">${ended.length} ended</span>
          </div>
          <div class="gw-grid">${ended.map(giveawayCardHTML).join('')}</div>
        </section>`;
    }

    body.innerHTML = html;
    // Replace any banner images that failed to load with the fallback icon.
    body.querySelectorAll('.gw-banner img').forEach(img => {
      img.addEventListener('error', () => {
        const wrapper = img.parentElement;
        if (!wrapper || !wrapper.classList.contains('gw-banner')) return;
        const ended = wrapper.closest('.gw-card.is-ended') !== null;
        wrapper.outerHTML = `<div class="gw-banner gw-banner-fallback${ended ? ' is-ended' : ''}"><i class="bi ${ended ? 'bi-trophy' : 'bi-gift-fill'}"></i></div>`;
      }, { once: true });
    });
    tickCountdowns(body, scheduleExpiryRefresh);
    removePageTimer(countdownTimer);
    countdownTimer = null;
    if (active.length) {
      countdownTimer = addPageTimer(() => tickCountdowns(body, scheduleExpiryRefresh), 1000);
    }
  }

  async function load(silent) {
    if (!silent) body.innerHTML = loadingPanelHTML('Loading giveaways...');
    let data;
    try {
      data = await ApiService.getGiveaways();
    } catch (err) {
      if (!container.isConnected) return;
      body.innerHTML = errorPanelHTML('Could not load giveaways', err.message, 'giveaways-retry');
      const retry = body.querySelector('#giveaways-retry');
      if (retry) retry.addEventListener('click', () => load(false));
      return;
    }
    if (!container.isConnected) return;
    paint(data);
  }

  await load(false);
}

// -- PHASE 3: OWNER PANEL ------------------------------------

const OWNER_TABS = [
  { id: 'bot', label: 'Bot Control', icon: 'bi-robot' },
  { id: 'messages', label: 'Messages', icon: 'bi-chat-dots' },
  { id: 'giveaways', label: 'Giveaways', icon: 'bi-gift' },
  { id: 'channels', label: 'Channels', icon: 'bi-sliders' },
  { id: 'audit', label: 'Audit Log', icon: 'bi-clock-history' },
];

const OWNER_CONFIG_GROUPS = [
  {
    id: 'site',
    title: 'Cards & Website',
    icon: 'bi-person-badge',
    help: 'Where member and staff cards are posted when someone shares theirs, plus the website cooldown.',
    fields: [
      { key: 'member_card_channel', type: 'channel', label: 'Member card channel', icon: 'bi-person-badge', alias: 'card share member', help: 'Where member cards get posted when someone shares theirs.' },
      { key: 'staff_card_channel', type: 'channel', label: 'Staff card channel', icon: 'bi-shield-check', alias: 'card share staff', help: 'Where staff cards get posted when someone shares theirs.' },
      { key: 'share_cooldown_seconds', type: 'number', label: 'Share cooldown (seconds)', icon: 'bi-hourglass-split', min: 0, max: 3600, alias: 'card cooldown timer', help: '0 = no cooldown. Applies per member, per card type.' },
      { key: 'announcement_channel', type: 'channel', label: 'Announcements channel', icon: 'bi-megaphone', alias: 'announcement announce news', help: 'Preselected channel in the Messages tab.' },
      { key: 'member_announcement_channel', type: 'channel', label: 'Member announcement channel', icon: 'bi-megaphone', alias: 'member announce channel', help: 'Messages posted here trigger an announcement notification for all members (including staff).' },
      { key: 'staff_announcement_channel', type: 'channel', label: 'Staff announcement channel', icon: 'bi-shield-check', alias: 'staff announce channel', help: 'Messages posted here trigger an announcement notification for staff only.' },
    ],
  },
  {
    id: 'messages',
    title: 'Welcome, Boosts & Bot Channels',
    icon: 'bi-chat-dots',
    help: 'Channels used for welcome messages, boost messages, chatbot, autoban, GIF conversion and trivia.',
    fields: [
      { key: 'welcome_channel', type: 'channel', label: 'Welcome messages channel', icon: 'bi-hand-thumbs-up', alias: 'welcome join greet new member', help: 'Where the bot welcomes new members.' },
      { key: 'boost_channel', type: 'channel', label: 'Boost messages channel', icon: 'bi-rocket-takeoff', alias: 'boost booster nitro server boost', help: 'Where the bot posts server boost messages.' },
      { key: 'chatbot_channel', type: 'channel', label: 'Chatbot channel', icon: 'bi-robot', alias: 'chatbot ai chat', help: 'Channel where non-owners can talk to the chatbot.' },
      { key: 'autoban_channel', type: 'channel', label: 'Autoban channel', icon: 'bi-person-slash', alias: 'autoban auto ban trap', help: 'Channel that triggers the automatic softban.' },
      { key: 'gif_channel', type: 'channel', label: 'GIF conversion channel', icon: 'bi-file-earmark-play', alias: 'gif convert video', help: 'Channel where GIF auto-conversion is enabled.' },
      { key: 'trivia_channel', type: 'channel', label: 'Trivia channel', icon: 'bi-question-circle', alias: 'trivia quiz game', help: 'Channel where the bot posts trivia questions.' },
    ],
  },
  {
    id: 'logs',
    title: 'Feedback & Logs',
    icon: 'bi-journal-text',
    help: 'Channels for reviews, suggestions, moderation logs and the owner panel audit log.',
    fields: [
      { key: 'review_channel', type: 'channel', label: 'Reviews channel', icon: 'bi-star', alias: 'review feedback rating', help: 'Where the bot posts member reviews.' },
      { key: 'suggestion_channel', type: 'channel', label: 'Suggestions channel', icon: 'bi-lightbulb', alias: 'suggestion idea', help: 'Where the bot posts member suggestions.' },
      { key: 'mod_log_channel', type: 'channel', label: 'Moderation log channel', icon: 'bi-journal-text', alias: 'mod log moderation action', help: 'Where moderation actions get logged.' },
      { key: 'audit_log_channel', type: 'channel', label: 'Website audit log channel', icon: 'bi-shield-lock', alias: 'audit log owner panel', help: 'Every owner panel action is also posted here.' },
    ],
  },
  {
    id: 'counting',
    title: 'Counting & Leaderboards',
    icon: 'bi-123',
    help: 'The counting game and the daily, weekly and monthly message leaderboards.',
    fields: [
      { key: 'counting_enabled', type: 'toggle', label: 'Counting enabled', icon: 'bi-hash', alias: 'counting count game number', help: 'Turn the counting game on or off.' },
      { key: 'counting_channel', type: 'channel', label: 'Counting channel', icon: 'bi-hash', alias: 'counting count number', help: 'Channel where the counting game runs.' },
      { key: 'leaderboard_daily_channel', type: 'channel', label: 'Daily leaderboard channel', icon: 'bi-bar-chart-line', alias: 'leaderboard daily messages', help: 'Channel for the daily message leaderboard. Leave empty to turn it off.' },
      { key: 'leaderboard_weekly_channel', type: 'channel', label: 'Weekly leaderboard channel', icon: 'bi-bar-chart-line', alias: 'leaderboard weekly messages', help: 'Channel for the weekly message leaderboard. Leave empty to turn it off.' },
      { key: 'leaderboard_monthly_channel', type: 'channel', label: 'Monthly leaderboard channel', icon: 'bi-bar-chart-line', alias: 'leaderboard monthly messages', help: 'Channel for the monthly message leaderboard. Leave empty to turn it off.' },
    ],
  },
  {
    id: 'tag',
    title: 'Server Tag Tracking',
    icon: 'bi-tags',
    help: 'Watches for the server tag/clan tag in member names, gives the reward role and posts in the notification channel.',
    fields: [
      { key: 'tag_enabled', type: 'toggle', label: 'Tag tracking enabled', icon: 'bi-tags', alias: 'tag clan tracking enabled', help: 'Turn server tag tracking on or off.' },
      { key: 'tag_channel', type: 'channel', label: 'Tag notification channel', icon: 'bi-megaphone', alias: 'tag clan notify', help: 'Where tag tracking announcements get posted.' },
      { key: 'tag_role', type: 'role', label: 'Tag reward role', icon: 'bi-award', alias: 'tag clan reward role', help: 'Role members get when they wear the server tag.' },
    ],
  },
  {
    id: 'vanity',
    title: 'Vanity URL Tracking',
    icon: 'bi-link-45deg',
    help: 'Gives a reward role when a member puts the server vanity code in their status.',
    fields: [
      { key: 'vanity_enabled', type: 'toggle', label: 'Vanity tracking enabled', icon: 'bi-link-45deg', alias: 'vanity url status enabled', help: 'Turn vanity URL tracking on or off.' },
      { key: 'vanity_code', type: 'text', label: 'Vanity code', icon: 'bi-input-cursor-text', maxLength: 64, placeholder: 'e.g. area69', alias: 'vanity code slug url', help: 'The vanity code without the slash (for example area69).' },
      { key: 'vanity_channel', type: 'channel', label: 'Vanity notification channel', icon: 'bi-megaphone', alias: 'vanity notify', help: 'Where vanity tracking announcements get posted.' },
      { key: 'vanity_role', type: 'role', label: 'Vanity reward role', icon: 'bi-award', alias: 'vanity reward role', help: 'Role members get when they show the vanity code.' },
    ],
  },
  {
    id: 'bump',
    title: 'Bump Reminders',
    icon: 'bi-arrow-up-circle',
    help: 'Reminds members to bump the server on Disboard and pings a role.',
    fields: [
      { key: 'bump_channel', type: 'channel', label: 'Bump reminder channel', icon: 'bi-megaphone', alias: 'bump disboard reminder', help: 'Where bump reminders get posted.' },
      { key: 'bump_role', type: 'role', label: 'Bump ping role', icon: 'bi-bell', alias: 'bump ping role', help: 'Role that gets pinged with bump reminders.' },
    ],
  },
  {
    id: 'more',
    title: 'Other Bot Features',
    icon: 'bi-toggles',
    help: 'Embed GIF reminders, persistent nicknames, snipe roles, GIF conversion limits and linked roles.',
    fields: [
      { key: 'embed_reminders_enabled', type: 'toggle', label: 'Embed GIF reminder', icon: 'bi-chat-square-text', alias: 'embed gif reminder permission', help: 'Reply when a member without embed permission posts a GIF link.' },
      { key: 'nickname_persist_enabled', type: 'toggle', label: 'Persistent nicknames', icon: 'bi-person-lines-fill', alias: 'nickname persist name', help: 'Keeps member nicknames saved when they change their name.' },
      { key: 'snipe_roles', type: 'multi-role', label: 'Snipe allowed roles', icon: 'bi-crosshair', alias: 'snipe roles messages', help: 'Roles allowed to use snipe commands. Leave empty to allow everyone.' },
      { key: 'gif_role_limits', type: 'gif-limits', label: 'GIF daily conversion limits', icon: 'bi-speedometer2', alias: 'gif limit role conversion', help: 'Daily GIF conversion limit for specific roles. Other members can convert 1 per day.' },
      { key: 'link_roles', type: 'link-roles', label: 'Linked roles', icon: 'bi-link', alias: 'linked roles role link', help: 'When a member has the first role, the bot also gives the selected roles. Removing it removes the linked roles.' },
    ],
  },
];

const OWNER_STATUS_LABELS = { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', invisible: 'Invisible', offline: 'Offline' };
const OWNER_ACTIVITY_LABELS = { none: 'No activity', playing: 'Playing', watching: 'Watching', listening: 'Listening to', competing: 'Competing in', streaming: 'Streaming' };

const OWNER_AUDIT_ICONS = {
  'announcement.send': 'bi-megaphone',
  'bot.stop': 'bi-pause-circle',
  'bot.resume': 'bi-play-circle',
  'presence.update': 'bi-broadcast',
  'settings.update': 'bi-sliders',
  'giveaway.edit': 'bi-pencil-square',
  'giveaway.end': 'bi-flag',
  'giveaway.reroll': 'bi-shuffle',
  'giveaway.delete': 'bi-trash',
  'giveaway.blacklist': 'bi-slash-circle',
  'giveaway.unblacklist': 'bi-person-check',
};

function ownerStatusLabel(status) {
  return OWNER_STATUS_LABELS[status] || 'Offline';
}

function ownerStatusDotHTML(status) {
  const s = ['online', 'idle', 'dnd', 'offline', 'invisible'].includes(status) ? status : 'offline';
  return `<span class="owner-dot is-${s}" title="${esc(ownerStatusLabel(s))}"></span>`;
}

function ownerActivityText(presence) {
  if (!presence || !presence.activity_type || presence.activity_type === 'none' || !presence.activity_text) {
    return 'No activity set';
  }
  const label = OWNER_ACTIVITY_LABELS[presence.activity_type] || presence.activity_type;
  return `${label} ${presence.activity_text}`;
}

function fmtDuration(totalSeconds) {
  let secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const days = Math.floor(secs / 86400); secs -= days * 86400;
  const hours = Math.floor(secs / 3600); secs -= hours * 3600;
  const mins = Math.floor(secs / 60); secs -= mins * 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function ownerChannelLabel(c) {
  const name = `#${c.name || c.id}`;
  return c.category ? `${c.category} / ${name}` : name;
}

function ownerChannelOptionsHTML(channels, selected) {
  const sel = selected ? String(selected) : '';
  return '<option value="">- Not set -</option>' + (channels || []).map(c =>
    `<option value="${esc(c.id)}"${String(c.id) === sel ? ' selected' : ''}>${esc(ownerChannelLabel(c))}</option>`
  ).join('');
}

function ownerPreviewColor(value) {
  let t = String(value || '').trim().toLowerCase();
  if (t.startsWith('#')) t = t.slice(1);
  if (t.startsWith('0x')) t = t.slice(2);
  if (/^[0-9a-f]{3}$/.test(t)) t = t.split('').map(c => c + c).join('');
  return /^[0-9a-f]{6}$/.test(t) ? '#' + t : '#2f7bff';
}

function annFieldRowHTML() {
  return `<div class="ann-field-row">
    <input type="text" data-f="name" maxlength="256" placeholder="Field name" aria-label="Field name">
    <input type="text" data-f="value" maxlength="1024" placeholder="Field value" aria-label="Field value">
    <label class="owner-inline-check"><input type="checkbox" data-f="inline"><span>Inline</span></label>
    <button type="button" class="owner-icon-btn" data-f="remove" aria-label="Remove field" title="Remove field"><i class="bi bi-x-lg"></i></button>
  </div>`;
}

function embedPreviewHTML(embed) {
  const title = (embed.title || '').trim();
  const description = (embed.description || '').trim();
  const authorName = (embed.author_name || '').trim();
  const footerText = (embed.footer_text || '').trim();
  const fields = embed.fields || [];
  const hasContent = title || description || fields.length || (embed.image_url || '').trim()
    || (embed.thumbnail_url || '').trim() || authorName || footerText;
  if (!hasContent) {
    return `<p class="owner-preview-empty"><i class="bi bi-eye"></i> Fill in the embed fields to see a preview here.</p>`;
  }
  const color = ownerPreviewColor(embed.color);
  const titleUrl = /^https?:\/\//i.test(embed.url || '') ? embed.url : '';
  const authorIcon = /^https?:\/\//i.test(embed.author_icon_url || '') ? embed.author_icon_url : '';
  const thumb = /^https?:\/\//i.test(embed.thumbnail_url || '') ? embed.thumbnail_url : '';
  const image = /^https?:\/\//i.test(embed.image_url || '') ? embed.image_url : '';
  const footerIcon = /^https?:\/\//i.test(embed.footer_icon_url || '') ? embed.footer_icon_url : '';
  const fieldsHtml = fields.length ? `<div class="dc-embed-fields">${fields.map(f => `
    <div class="dc-embed-field${f.inline ? ' is-inline' : ''}">
      ${f.name ? `<div class="dc-embed-field-name">${esc(f.name)}</div>` : ''}
      ${f.value ? `<div class="dc-embed-field-value">${fmtDiscordText(f.value)}</div>` : ''}
    </div>`).join('')}</div>` : '';
  const footerParts = [];
  if (footerText) footerParts.push(`<span>${esc(footerText)}</span>`);
  if (embed.timestamp) footerParts.push(`<span>${esc(fmtDateTime(new Date()))}</span>`);
  return `
    <div class="dc-embed" style="border-left-color:${color}">
      <div class="dc-embed-inner">
        ${authorName ? `<div class="dc-embed-author">${authorIcon ? `<img src="${esc(authorIcon)}" alt="">` : ''}<span>${esc(authorName)}</span></div>` : ''}
        <div class="dc-embed-main">
          <div class="dc-embed-content">
            ${title ? `<div class="dc-embed-title">${titleUrl ? `<a href="${esc(titleUrl)}" target="_blank" rel="noreferrer">${esc(title)}</a>` : esc(title)}</div>` : ''}
            ${description ? `<div class="dc-embed-desc">${fmtDiscordText(description)}</div>` : ''}
            ${fieldsHtml}
            ${image ? `<img src="${esc(image)}" alt="" class="dc-embed-image">` : ''}
          </div>
          ${thumb ? `<img src="${esc(thumb)}" alt="" class="dc-embed-thumb">` : ''}
        </div>
        ${footerParts.length ? `<div class="dc-embed-footer">${footerIcon ? `<img src="${esc(footerIcon)}" alt="">` : ''}${footerParts.join('<span class="dc-embed-footer-sep">•</span>')}</div>` : ''}
      </div>
    </div>`;
}

function ownerAuditEntryHTML(entry) {
  const icon = OWNER_AUDIT_ICONS[entry.action] || 'bi-dot';
  const hasDetails = entry.details && typeof entry.details === 'object' && Object.keys(entry.details).length > 0;
  const details = hasDetails
    ? `<details class="owner-audit-details"><summary>Details</summary><pre>${esc(JSON.stringify(entry.details, null, 2))}</pre></details>`
    : '';
  return `<div class="owner-audit-item">
    <span class="owner-audit-icon"><i class="bi ${icon}"></i></span>
    <div class="owner-audit-main">
      <div class="owner-audit-top">
        <strong>${esc(entry.summary || entry.action)}</strong>
        <span class="owner-audit-action">${esc(entry.action || '')}</span>
      </div>
      <div class="owner-audit-meta"><i class="bi bi-clock"></i> ${esc(fmtDateTime(entry.ts))} <span class="owner-dot-sep">·</span> by ${esc(entry.actor_name || 'Owner')}</div>
      ${details}
    </div>
  </div>`;
}

function giveawayEditFormHTML(gw) {
  return `<form class="owner-gw-edit-form form-grid" data-gw-edit-form="${esc(gw.id)}" novalidate>
    <div class="field">
      <label>Prize</label>
      <input type="text" maxlength="200" data-edit="prize" value="${esc(gw.prize || '')}">
    </div>
    <div class="field">
      <label>Winners</label>
      <input type="number" min="1" max="50" data-edit="winners_count" value="${esc(gw.winners_count || 1)}">
    </div>
    <div class="field">
      <label>Time change (minutes)</label>
      <input type="number" data-edit="extend_minutes" value="0">
      <span class="field-hint">Positive adds time, negative takes time away.</span>
    </div>
    <div class="field">
      <label>Image link (optional)</label>
      <input type="url" maxlength="2048" data-edit="image_url" value="${esc(gw.image_url || '')}">
    </div>
    <div class="field wide">
      <label>Description (optional)</label>
      <textarea rows="2" maxlength="2000" data-edit="description">${esc(gw.description || '')}</textarea>
    </div>
    <div class="form-actions owner-form-actions">
      <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save Changes</button>
      <button type="button" class="btn btn-ghost btn-sm" data-gw-edit-cancel>Cancel</button>
    </div>
  </form>`;
}

async function renderOwner(container) {
  if (!Auth.user) {
    renderLoginRequired(container, {
      title: 'Owner Panel',
      desc: 'Log in with the owner Discord account to open the owner panel.',
    });
    return;
  }
  const me = await Auth.refresh();
  if (!me) {
    renderLoginRequired(container, {
      title: 'Owner Panel',
      desc: 'Log in with the owner Discord account to open the owner panel.',
    });
    return;
  }
  if (!me.user || !me.user.is_owner) {
    renderMessagePanel(container, 'Owners Only', 'This page is only for the owner of Area 69. Mods and members cannot open it.', '/dashboard', 'Back to My Dashboard');
    return;
  }

  container.innerHTML = `<div class="page-section owner-page">${loadingPanelHTML('Loading owner panel...')}</div>`;
  let overview;
  try {
    overview = await Auth.api('/api/owner/overview');
  } catch (err) {
    if (!container.isConnected) return;
    container.innerHTML = `<div class="page-section owner-page">${errorPanelHTML('Could not open the owner panel', err.message, 'owner-retry')}</div>`;
    const retry = container.querySelector('#owner-retry');
    if (retry) retry.addEventListener('click', () => renderOwner(container));
    return;
  }
  if (!container.isConnected) return;

  const state = {
    tab: 'bot',
    overview,
    giveaways: null,
    gwLoading: false,
    gwError: null,
    gwEditId: null,
    gwTimer: null,
    gwExpireReloadAt: 0,
    audit: null,
    auditFilter: '',
    auditLoading: false,
    auditError: null,
    channelSearch: '',
    configSnapshot: null,
    cleanupChannels: null,
  };

  container.innerHTML = `
    <div class="page-section owner-page">
      <div class="owner-header">
        <div>
          <span class="section-eyebrow">Owner Panel</span>
          <h1>Control Room</h1>
          <p>Change the bot's status, post messages, manage giveaways and channels, and check who did what. Only you can see this page.</p>
        </div>
        <div class="owner-header-actions">
          <a href="/dashboard" class="btn btn-ghost btn-sm" data-link><i class="bi bi-arrow-left"></i> My Dashboard</a>
          <button type="button" class="btn btn-ghost btn-sm" id="owner-refresh-btn"><i class="bi bi-arrow-repeat"></i> Refresh</button>
        </div>
      </div>
      <div class="owner-status-strip" id="owner-status-strip"></div>
      <nav class="owner-tabs" role="tablist" aria-label="Owner panel sections">
        ${OWNER_TABS.map(t => `<button type="button" class="owner-tab-btn" role="tab" id="owner-tab-${t.id}" data-owner-tab="${t.id}" aria-controls="owner-tab-body"><i class="bi ${t.icon}"></i> ${esc(t.label)}</button>`).join('')}
      </nav>
      <div class="owner-tab-body" id="owner-tab-body" role="tabpanel"></div>
    </div>`;
  const tabBody = container.querySelector('#owner-tab-body');

  function api(method, path, body) {
    return Auth.api(path, body === undefined ? { method } : { method, body });
  }
  function botData() { return (state.overview && state.overview.bot) || {}; }
  function settingsData() { return (state.overview && state.overview.settings) || {}; }
  function channelsData() { return (state.overview && state.overview.channels) || []; }
  function rolesData() { return (state.overview && state.overview.roles) || []; }
  function roleName(rid) {
    const role = rolesData().find(r => String(r.id) === String(rid));
    return role ? role.name : `Role ${rid}`;
  }

  // ---- shared pieces -------------------------------------------------------

  function statusStripHTML() {
    const bot = botData();
    const guild = (state.overview && state.overview.guild) || {};
    const status = bot.status || 'offline';
    return `
      <div class="owner-chip" id="owner-chip-status">
        ${ownerStatusDotHTML(status)}
        <span class="owner-chip-label">Bot</span>
        <strong class="owner-chip-value">${esc(ownerStatusLabel(status))}</strong>
      </div>
      <div class="owner-chip${bot.stopped ? ' is-warn' : ''}" id="owner-chip-replies">
        <i class="bi ${bot.stopped ? 'bi-pause-circle' : 'bi-chat-dots'}"></i>
        <span class="owner-chip-label">Replies</span>
        <strong class="owner-chip-value">${bot.stopped ? 'Stopped' : 'Running'}</strong>
      </div>
      <div class="owner-chip" id="owner-chip-guild">
        <i class="bi bi-discord"></i>
        <span class="owner-chip-label">${esc(guild.name || 'Server')}</span>
        <strong class="owner-chip-value">${Number(guild.member_count || 0)} members</strong>
      </div>
      <div class="owner-chip" id="owner-chip-giveaways">
        <i class="bi bi-gift"></i>
        <span class="owner-chip-label">Giveaways</span>
        <strong class="owner-chip-value">${Number(bot.giveaways_active || 0)} active</strong>
      </div>`;
  }

  function updateStatusStrip() {
    const strip = container.querySelector('#owner-status-strip');
    if (strip) strip.innerHTML = statusStripHTML();
  }

  // ---- Bot Control tab -----------------------------------------------------

  function botTabHTML() {
    const bot = botData();
    const guild = (state.overview && state.overview.guild) || {};
    const liveStatus = bot.status || 'offline';
    const saved = bot.saved_presence || bot.presence || {};
    let status = saved.status;
    if (!['online', 'idle', 'dnd', 'invisible'].includes(status)) {
      status = ['online', 'idle', 'dnd'].includes(liveStatus) ? liveStatus : 'online';
    }
    let activityType = saved.activity_type;
    if (!['none', 'playing', 'watching', 'listening', 'competing', 'streaming'].includes(activityType)) activityType = 'none';
    const activityText = saved.activity_text || '';
    const streamUrl = saved.stream_url || '';
    const stopped = !!bot.stopped;
    return `
      <div class="owner-grid">
        <section class="card owner-card">
          <div class="owner-card-head">
            <h3><i class="bi bi-robot"></i> Bot Status</h3>
            <span class="owner-live-badge" id="owner-bot-live">${ownerStatusDotHTML(liveStatus)} ${esc(ownerStatusLabel(liveStatus))}</span>
          </div>
          <div class="owner-bot-profile">
            <img src="${esc(secureUrl(bot.avatar || '/logo-128.png'))}" alt="" class="owner-bot-avatar">
            <div class="owner-bot-meta">
              <strong>${esc(bot.name || 'Area 69')}</strong>
              <span class="owner-bot-id">ID: ${esc(bot.id || '-')}</span>
              <span class="owner-bot-activity" id="owner-bot-activity">${esc(ownerActivityText(bot.presence))}</span>
            </div>
          </div>
          <div class="owner-stat-grid">
            <div class="owner-stat">
              <span class="owner-stat-label">Latency</span>
              <strong class="owner-stat-value" id="owner-stat-latency">${esc(String(bot.latency_ms ?? 0))} ms</strong>
            </div>
            <div class="owner-stat">
              <span class="owner-stat-label">Uptime</span>
              <strong class="owner-stat-value" id="owner-stat-uptime">${esc(fmtDuration(bot.uptime_seconds || 0))}</strong>
            </div>
            <div class="owner-stat">
              <span class="owner-stat-label">Giveaways</span>
              <strong class="owner-stat-value" id="owner-stat-giveaways">${esc(String(bot.giveaways_active ?? 0))} active</strong>
              <span class="owner-stat-sub">${esc(String(bot.giveaways_ended ?? 0))} ended</span>
            </div>
            <div class="owner-stat">
              <span class="owner-stat-label">Server</span>
              <strong class="owner-stat-value">${esc(guild.name || '-')}</strong>
              <span class="owner-stat-sub">${esc(String(guild.member_count ?? 0))} members</span>
            </div>
          </div>
          <div class="owner-banner is-warn" id="owner-stopped-banner"${stopped ? '' : ' hidden'}>
            <i class="bi bi-pause-circle"></i>
            <span>The bot is paused and will ignore messages until you resume it.</span>
          </div>
          <div class="owner-bot-controls">
            <div class="owner-bot-controls-text">
              <strong>${stopped ? 'Replies are paused' : 'Replies are running'}</strong>
              <span>Stopping the bot only pauses its replies. It stays online and you can resume it any time.</span>
            </div>
            <span class="owner-action-slot" id="owner-stop-slot"></span>
          </div>
        </section>

        <section class="card owner-card">
          <h3><i class="bi bi-broadcast"></i> Change Bot Status</h3>
          <p class="section-help">This updates the bot's status and activity on Discord right away. It is also saved and used again when the bot restarts.</p>
          <form id="owner-presence-form" class="form-grid" novalidate>
            <div class="field">
              <label for="presence-status"><i class="bi bi-circle-fill"></i> Status</label>
              <select id="presence-status">
                ${['online', 'idle', 'dnd', 'invisible'].map(s => `<option value="${s}"${s === status ? ' selected' : ''}>${esc(OWNER_STATUS_LABELS[s])}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="presence-activity-type"><i class="bi bi-activity"></i> Activity</label>
              <select id="presence-activity-type">
                ${['none', 'playing', 'watching', 'listening', 'competing', 'streaming'].map(t => `<option value="${t}"${t === activityType ? ' selected' : ''}>${esc(OWNER_ACTIVITY_LABELS[t])}</option>`).join('')}
              </select>
            </div>
            <div class="field wide" id="presence-text-field">
              <label for="presence-activity-text"><i class="bi bi-chat-left-text"></i> Activity text</label>
              <input id="presence-activity-text" type="text" maxlength="128" placeholder="e.g. 69 help | 4rea69.me" value="${esc(activityText)}">
            </div>
            <div class="field wide" id="presence-stream-field">
              <label for="presence-stream-url"><i class="bi bi-tv"></i> Stream link</label>
              <input id="presence-stream-url" type="url" maxlength="2048" placeholder="https://twitch.tv/..." value="${esc(streamUrl)}">
              <span class="field-hint">Needed for Streaming. Twitch or YouTube links look best on Discord.</span>
            </div>
            <div class="form-actions">
              <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save Status</button>
            </div>
          </form>
        </section>
      </div>`;
  }

  function syncPresenceFields() {
    const typeEl = tabBody.querySelector('#presence-activity-type');
    const textField = tabBody.querySelector('#presence-text-field');
    const streamField = tabBody.querySelector('#presence-stream-field');
    if (!typeEl) return;
    if (textField) textField.hidden = typeEl.value === 'none';
    if (streamField) streamField.hidden = typeEl.value !== 'streaming';
  }

  function updateBotLiveWidgets() {
    if (state.tab !== 'bot') return;
    const bot = botData();
    const status = bot.status || 'offline';
    const live = tabBody.querySelector('#owner-bot-live');
    if (live) live.innerHTML = `${ownerStatusDotHTML(status)} ${esc(ownerStatusLabel(status))}`;
    const act = tabBody.querySelector('#owner-bot-activity');
    if (act) act.textContent = ownerActivityText(bot.presence);
    const lat = tabBody.querySelector('#owner-stat-latency');
    if (lat) lat.textContent = `${Number(bot.latency_ms || 0)} ms`;
    const up = tabBody.querySelector('#owner-stat-uptime');
    if (up) up.textContent = fmtDuration(bot.uptime_seconds || 0);
    const gw = tabBody.querySelector('#owner-stat-giveaways');
    if (gw) gw.textContent = `${Number(bot.giveaways_active || 0)} active`;
    const banner = tabBody.querySelector('#owner-stopped-banner');
    if (banner) banner.hidden = !bot.stopped;
    const controlsText = tabBody.querySelector('.owner-bot-controls-text');
    const stoppedNow = !!bot.stopped;
    if (controlsText) {
      controlsText.innerHTML = `<strong>${stoppedNow ? 'Replies are paused' : 'Replies are running'}</strong><span>Stopping the bot only pauses its replies. It stays online and you can resume it any time.</span>`;
    }
    const slot = tabBody.querySelector('#owner-stop-slot');
    const slotShowsResume = !!(slot && slot.querySelector('[data-bot-resume]'));
    if (slot && slot.dataset.armed !== '1' && stoppedNow !== slotShowsResume) paintStopSlot();
  }

  function paintStopSlot() {
    const slot = tabBody.querySelector('#owner-stop-slot');
    if (!slot) return;
    delete slot.dataset.armed;
    if (botData().stopped) {
      slot.innerHTML = `<button type="button" class="btn btn-primary btn-sm" data-bot-resume><i class="bi bi-play-fill"></i> Resume Replies</button>`;
      slot.querySelector('[data-bot-resume]').addEventListener('click', doResume);
    } else {
      slot.innerHTML = `<button type="button" class="btn btn-danger btn-sm" data-bot-stop><i class="bi bi-pause-fill"></i> Stop Replies</button>`;
      slot.querySelector('[data-bot-stop]').addEventListener('click', () => {
        armConfirm(slot, {
          question: 'Stop the bot from replying to messages?',
          confirmLabel: 'Yes, stop replies',
          run: doStop,
          restore: paintStopSlot,
        });
      });
    }
  }

  async function doStop() {
    try {
      const data = await api('POST', '/api/owner/bot/stop');
      state.overview.bot.stopped = true;
      showNotification(data.message || 'Bot replies stopped.', 'success');
      updateStatusStrip();
      if (state.tab === 'bot') paintTab();
      return true;
    } catch (err) {
      showNotification(err.message || 'Could not stop the bot.', 'error');
      return false;
    }
  }

  async function doResume() {
    try {
      const data = await api('POST', '/api/owner/bot/resume');
      state.overview.bot.stopped = false;
      showNotification(data.message || 'Bot replies resumed.', 'success');
      updateStatusStrip();
      if (state.tab === 'bot') paintTab();
    } catch (err) {
      showNotification(err.message || 'Could not resume the bot.', 'error');
    }
  }

  function bindBotEvents() {
    paintStopSlot();
    const typeEl = tabBody.querySelector('#presence-activity-type');
    if (typeEl) typeEl.addEventListener('change', syncPresenceFields);
    syncPresenceFields();
    const form = tabBody.querySelector('#owner-presence-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        status: tabBody.querySelector('#presence-status').value,
        activity_type: typeEl.value,
        activity_text: tabBody.querySelector('#presence-activity-text').value,
        stream_url: tabBody.querySelector('#presence-stream-url').value,
      };
      const btn = form.querySelector('button[type="submit"]');
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
      try {
        const data = await api('PUT', '/api/owner/bot/presence', body);
        const bot = state.overview.bot;
        bot.presence = data.presence;
        bot.saved_presence = data.presence;
        bot.status = data.presence.status;
        updateStatusStrip();
        showNotification(data.message || 'Bot presence updated!', 'success');
        if (state.tab === 'bot') paintTab();
      } catch (err) {
        showNotification(err.message || 'Could not update the bot status.', 'error');
        btn.disabled = false;
        btn.innerHTML = original;
      }
    });
  }

  // ---- Announcements tab ---------------------------------------------------

  function announceTabHTML() {
    const channels = channelsData();
    const roles = rolesData();
    const defaultChannel = settingsData().announcement_channel ? String(settingsData().announcement_channel) : '';
    return `
      <div class="owner-announce-layout">
        <form id="owner-announce-form" class="card owner-card form-grid" novalidate>
          <div class="owner-card-head owner-card-head-wide">
            <h3><i class="bi bi-chat-dots"></i> Send a Message</h3>
            <span class="owner-muted">Posts as the bot in any channel</span>
          </div>
          <div class="field">
            <label for="ann-channel"><i class="bi bi-hash"></i> Channel</label>
            <select id="ann-channel">
              ${channels.length
        ? channels.map(c => `<option value="${esc(c.id)}"${String(c.id) === defaultChannel ? ' selected' : ''}>${esc(ownerChannelLabel(c))}</option>`).join('')
        : '<option value="">No channels found</option>'}
            </select>
          </div>
          <div class="field">
            <label for="ann-ping"><i class="bi bi-bell"></i> Ping</label>
            <select id="ann-ping">
              <option value="none">No ping</option>
              <option value="here">@here - online members</option>
              <option value="everyone">@everyone - everyone</option>
              ${roles.map(r => `<option value="${esc(r.id)}">@${esc(r.name)} role</option>`).join('')}
            </select>
          </div>
          <div class="field wide">
            <label for="ann-content"><i class="bi bi-chat-left-text"></i> Message <span class="field-hint">(optional if the embed has content)</span></label>
            <textarea id="ann-content" rows="4" maxlength="2000" placeholder="Write what you want to say..."></textarea>
            <span class="field-hint owner-char-count" id="ann-content-count">0 / 2000</span>
          </div>

          <label class="check-row owner-embed-toggle">
            <input type="checkbox" id="ann-embed-enabled">
            <span>Add an embed (rich card with title, color, fields and images)</span>
          </label>

          <div id="ann-embed-builder" class="owner-embed-builder" hidden>
            <div class="owner-builder-grid">
              <div class="field">
                <label for="ann-embed-title">Embed title</label>
                <input id="ann-embed-title" type="text" maxlength="256" placeholder="Big news!">
              </div>
              <div class="field">
                <label for="ann-embed-url">Title link (optional)</label>
                <input id="ann-embed-url" type="url" maxlength="2048" placeholder="https://4rea69.me">
              </div>
              <div class="field wide">
                <label for="ann-embed-description">Embed text</label>
                <textarea id="ann-embed-description" rows="4" maxlength="4096" placeholder="Write the details here. Discord markdown works."></textarea>
              </div>
              <div class="field">
                <label for="ann-embed-color">Color</label>
                <div class="owner-color-row">
                  <span class="owner-color-swatch" id="ann-color-swatch" style="background:#2f7bff"></span>
                  <input id="ann-embed-color" type="text" maxlength="7" placeholder="#2f7bff" value="#2f7bff">
                  <input id="ann-embed-color-picker" type="color" value="#2f7bff" aria-label="Pick embed color">
                </div>
              </div>
              <div class="field">
                <label>Footer options</label>
                <label class="check-row owner-inline-check owner-timestamp-check">
                  <input type="checkbox" id="ann-embed-timestamp">
                  <span>Show the current time in the footer</span>
                </label>
              </div>
              <div class="field wide">
                <label>Embed fields <span class="field-hint">(optional, up to 25)</span></label>
                <div id="ann-fields" class="owner-fields-list"></div>
                <button type="button" class="btn btn-ghost btn-sm owner-add-field-btn" id="ann-add-field"><i class="bi bi-plus-lg"></i> Add Field</button>
              </div>
              <div class="field">
                <label for="ann-embed-image">Image link (optional)</label>
                <input id="ann-embed-image" type="url" maxlength="2048" placeholder="https://.../banner.png">
              </div>
              <div class="field">
                <label for="ann-embed-thumb">Thumbnail link (optional)</label>
                <input id="ann-embed-thumb" type="url" maxlength="2048" placeholder="https://.../icon.png">
              </div>
              <div class="field">
                <label for="ann-embed-author">Author name (optional)</label>
                <input id="ann-embed-author" type="text" maxlength="256" placeholder="Area 69">
              </div>
              <div class="field">
                <label for="ann-embed-author-icon">Author icon link (optional)</label>
                <input id="ann-embed-author-icon" type="url" maxlength="2048" placeholder="https://.../icon.png">
              </div>
              <div class="field">
                <label for="ann-embed-author-url">Author link (optional)</label>
                <input id="ann-embed-author-url" type="url" maxlength="2048" placeholder="https://4rea69.me">
              </div>
              <div class="field">
                <label for="ann-embed-footer">Footer text (optional)</label>
                <input id="ann-embed-footer" type="text" maxlength="2048" placeholder="Area 69 • 4rea69.me">
              </div>
              <div class="field">
                <label for="ann-embed-footer-icon">Footer icon link (optional)</label>
                <input id="ann-embed-footer-icon" type="url" maxlength="2048" placeholder="https://.../icon.png">
              </div>
            </div>
          </div>

          <div class="form-actions owner-announce-actions">
            <button type="submit" class="btn btn-primary btn-sm" id="ann-send-btn"><i class="bi bi-send"></i> Send Message</button>
            <span class="owner-action-slot" id="ann-confirm-slot"></span>
            <button type="button" class="btn btn-ghost btn-sm" id="ann-reset-btn"><i class="bi bi-arrow-counterclockwise"></i> Clear</button>
          </div>
          <div class="owner-result" id="ann-result" hidden></div>
        </form>

        <aside class="card owner-card owner-preview-panel">
          <div class="owner-card-head">
            <h3><i class="bi bi-eye"></i> Live Preview</h3>
            <span class="owner-muted">Approximate Discord look</span>
          </div>
          <div class="dc-message-preview" id="ann-preview"></div>
          <p class="section-help">The preview is a guide - Discord may wrap text a little differently on different screens.</p>
        </aside>
      </div>`;
  }

  function announceField(sel) { return tabBody.querySelector(sel); }

  function readAnnounceEmbed() {
    const fields = [];
    tabBody.querySelectorAll('#ann-fields .ann-field-row').forEach(row => {
      const name = row.querySelector('[data-f="name"]').value.trim();
      const value = row.querySelector('[data-f="value"]').value.trim();
      const inline = row.querySelector('[data-f="inline"]').checked;
      if (name || value) fields.push({ name, value, inline });
    });
    return {
      title: announceField('#ann-embed-title').value,
      description: announceField('#ann-embed-description').value,
      url: announceField('#ann-embed-url').value.trim(),
      color: announceField('#ann-embed-color').value.trim(),
      fields,
      image_url: announceField('#ann-embed-image').value.trim(),
      thumbnail_url: announceField('#ann-embed-thumb').value.trim(),
      author_name: announceField('#ann-embed-author').value,
      author_url: announceField('#ann-embed-author-url').value.trim(),
      author_icon_url: announceField('#ann-embed-author-icon').value.trim(),
      footer_text: announceField('#ann-embed-footer').value,
      footer_icon_url: announceField('#ann-embed-footer-icon').value.trim(),
      timestamp: announceField('#ann-embed-timestamp').checked,
    };
  }

  function previewPingPrefix() {
    const pingEl = announceField('#ann-ping');
    const ping = pingEl ? pingEl.value : 'none';
    if (ping === 'here') return '@here ';
    if (ping === 'everyone') return '@everyone ';
    if (/^\d+$/.test(ping)) {
      const role = rolesData().find(r => String(r.id) === ping);
      return `@${role ? role.name : 'role'} `;
    }
    return '';
  }

  function updateAnnouncePreview() {
    const preview = announceField('#ann-preview');
    if (!preview) return;
    const contentEl = announceField('#ann-content');
    const content = contentEl ? contentEl.value : '';
    const prefix = previewPingPrefix();
    const count = announceField('#ann-content-count');
    if (count) count.textContent = `${content.length + prefix.length} / 2000`;
    const embedOn = !!(announceField('#ann-embed-enabled') && announceField('#ann-embed-enabled').checked);
    const contentHtml = (content.trim() || prefix.trim())
      ? `<div class="dc-message-text">${prefix ? `<span class="dc-mention">${esc(prefix.trim())}</span> ` : ''}${fmtDiscordText(content)}</div>`
      : '';
    const embedHtml = embedOn ? embedPreviewHTML(readAnnounceEmbed()) : '';
    if (!contentHtml && !embedHtml) {
      preview.innerHTML = `<p class="owner-preview-empty"><i class="bi bi-eye"></i> Write a message or turn on an embed to see a preview here.</p>`;
      return;
    }
    preview.innerHTML = `${contentHtml}${embedHtml}`;
  }

  function syncAnnounceColor(value) {
    const swatch = announceField('#ann-color-swatch');
    if (swatch) swatch.style.background = ownerPreviewColor(value);
  }

  function addAnnFieldRow() {
    const list = announceField('#ann-fields');
    if (!list) return;
    if (list.children.length >= 25) {
      showNotification('An embed can have at most 25 fields.', 'error');
      return;
    }
    list.insertAdjacentHTML('beforeend', annFieldRowHTML());
    updateAnnouncePreview();
  }

  function resetAnnounceBuilder() {
    const builder = announceField('#ann-embed-builder');
    if (!builder) return;
    ['#ann-embed-title', '#ann-embed-url', '#ann-embed-description', '#ann-embed-image', '#ann-embed-thumb',
      '#ann-embed-author', '#ann-embed-author-url', '#ann-embed-author-icon', '#ann-embed-footer', '#ann-embed-footer-icon',
    ].forEach(sel => {
      const el = announceField(sel);
      if (el) el.value = '';
    });
    const ts = announceField('#ann-embed-timestamp');
    if (ts) ts.checked = false;
    const color = announceField('#ann-embed-color');
    if (color) color.value = '#2f7bff';
    const picker = announceField('#ann-embed-color-picker');
    if (picker) picker.value = '#2f7bff';
    syncAnnounceColor('#2f7bff');
    const list = announceField('#ann-fields');
    if (list) list.innerHTML = '';
    builder.hidden = true;
  }

  async function sendAnnouncement() {
    const embedOn = !!(announceField('#ann-embed-enabled') && announceField('#ann-embed-enabled').checked);
    const payload = {
      channel_id: announceField('#ann-channel').value,
      content: announceField('#ann-content').value,
      ping: announceField('#ann-ping').value,
      embed: embedOn ? readAnnounceEmbed() : null,
    };
    if (!payload.channel_id) throw new Error('Pick a channel first.');
    const data = await api('POST', '/api/owner/message', payload);
    showNotification(data.message || 'Message posted!', 'success');
    const result = announceField('#ann-result');
    if (result) {
      result.hidden = false;
      result.innerHTML = `<div class="owner-banner is-success">
        <i class="bi bi-check-circle"></i>
        <span>${esc(data.message || 'Announcement posted!')}</span>
        ${data.message_url ? `<a class="btn btn-ghost btn-sm" href="${esc(secureUrl(data.message_url))}" target="_blank" rel="noreferrer"><i class="bi bi-box-arrow-up-right"></i> Open in Discord</a>` : ''}
      </div>`;
    }
    const contentEl = announceField('#ann-content');
    if (contentEl) contentEl.value = '';
    const toggle = announceField('#ann-embed-enabled');
    if (toggle) toggle.checked = false;
    resetAnnounceBuilder();
    updateAnnouncePreview();
  }

  function bindAnnounceEvents() {
    const form = announceField('#owner-announce-form');
    if (!form) return;
    const embedToggle = announceField('#ann-embed-enabled');
    const builder = announceField('#ann-embed-builder');
    embedToggle.addEventListener('change', () => {
      builder.hidden = !embedToggle.checked;
      updateAnnouncePreview();
    });
    const colorText = announceField('#ann-embed-color');
    const colorPicker = announceField('#ann-embed-color-picker');
    colorText.addEventListener('input', () => {
      syncAnnounceColor(colorText.value);
      if (/^#?[0-9a-fA-F]{6}$/.test(colorText.value.trim())) {
        colorPicker.value = ownerPreviewColor(colorText.value);
      }
    });
    colorPicker.addEventListener('input', () => {
      colorText.value = colorPicker.value;
      syncAnnounceColor(colorPicker.value);
    });
    announceField('#ann-add-field').addEventListener('click', addAnnFieldRow);
    announceField('#ann-fields').addEventListener('click', (e) => {
      const remove = e.target.closest('[data-f="remove"]');
      if (!remove) return;
      remove.closest('.ann-field-row').remove();
      updateAnnouncePreview();
    });
    const confirmSlot = announceField('#ann-confirm-slot');
    announceField('#ann-ping').addEventListener('change', () => {
      if (confirmSlot) {
        confirmSlot.innerHTML = '';
        delete confirmSlot.dataset.armed;
      }
    });
    form.addEventListener('input', updateAnnouncePreview);
    form.addEventListener('change', updateAnnouncePreview);

    announceField('#ann-reset-btn').addEventListener('click', () => {
      announceField('#ann-content').value = '';
      embedToggle.checked = false;
      resetAnnounceBuilder();
      const result = announceField('#ann-result');
      if (result) { result.hidden = true; result.innerHTML = ''; }
      if (confirmSlot) { confirmSlot.innerHTML = ''; delete confirmSlot.dataset.armed; }
      updateAnnouncePreview();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const sendBtn = announceField('#ann-send-btn');
      const original = sendBtn.innerHTML;
      const runSend = async () => {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Sending...';
        try {
          await sendAnnouncement();
          if (confirmSlot) { confirmSlot.innerHTML = ''; delete confirmSlot.dataset.armed; }
          return true;
        } catch (err) {
          showNotification(err.message || 'Could not send the announcement.', 'error');
          return false;
        } finally {
          sendBtn.disabled = false;
          sendBtn.innerHTML = original;
        }
      };
      const ping = announceField('#ann-ping').value;
      if (ping === 'here' || ping === 'everyone') {
        armConfirm(confirmSlot, {
          question: ping === 'everyone'
            ? 'This will ping @everyone in the server. Send it?'
            : 'This will ping @here (everyone online). Send it?',
          confirmLabel: 'Yes, send it',
          run: runSend,
          restore: () => { confirmSlot.innerHTML = ''; delete confirmSlot.dataset.armed; },
        });
        return;
      }
      if (confirmSlot) { confirmSlot.innerHTML = ''; delete confirmSlot.dataset.armed; }
      await runSend();
    });
  }

  // ---- Channels tab --------------------------------------------------------

  // ---- Channels tab (all bot config) --------------------------------------

  function ownerPickerItemLabel(kind, item) {
    if (kind === 'channel') return ownerChannelLabel(item);
    return `@${item.name || item.id}`;
  }

  function ownerPickerDisplay(kind, value) {
    if (!value) return 'Not set';
    const items = kind === 'channel' ? channelsData() : rolesData();
    const found = items.find(it => String(it.id) === String(value));
    if (!found) return `Unknown ${kind} (${value})`;
    return ownerPickerItemLabel(kind, found);
  }

  function ownerPickerHTML(kind, value, opts = {}) {
    const selected = value ? String(value) : '';
    const clearable = opts.clearable !== false;
    const compact = !!opts.compact;
    const key = opts.key || '';
    const label = ownerPickerDisplay(kind, selected);
    const hiddenAttr = key
      ? `data-config-key="${esc(key)}" data-config-type="${esc(kind)}"`
      : 'data-row-role';
    return `<div class="owner-picker${compact ? ' is-compact' : ''}${selected ? '' : ' is-empty'}" data-picker-kind="${esc(kind)}" data-picker-clear="${clearable ? 'true' : 'false'}" data-picker-value="${esc(selected)}">
      <button type="button" class="owner-picker-toggle" data-picker-toggle aria-haspopup="listbox" aria-expanded="false">
        <span class="owner-picker-label">${esc(label)}</span>
        <i class="bi bi-chevron-down"></i>
      </button>
      <div class="owner-picker-menu" hidden>
        <div class="owner-picker-search-row">
          <i class="bi bi-search"></i>
          <input type="search" class="owner-picker-search" placeholder="${kind === 'channel' ? 'Search channels by name or ID...' : 'Search roles by name or ID...'}" autocomplete="off" spellcheck="false">
        </div>
        <div class="owner-picker-list" role="listbox"></div>
      </div>
      <input type="hidden" ${hiddenAttr} value="${esc(selected)}">
    </div>`;
  }

  function renderPickerList(picker) {
    const kind = picker.dataset.pickerKind === 'role' ? 'role' : 'channel';
    const selected = picker.dataset.pickerValue || '';
    const clearable = picker.dataset.pickerClear !== 'false';
    const list = picker.querySelector('.owner-picker-list');
    if (!list) return;
    const items = kind === 'channel' ? channelsData() : rolesData();
    const parts = [];
    if (clearable) {
      parts.push(`<button type="button" class="owner-picker-option is-clear${selected ? '' : ' is-selected'}" data-option-value="" data-option-label="Not set" data-option-search="" role="option"><span class="owner-picker-option-label">- Not set -</span></button>`);
    }
    (items || []).forEach(item => {
      const id = String(item.id);
      const label = ownerPickerItemLabel(kind, item);
      const search = `${item.name || ''} ${id} ${item.category || ''}`.toLowerCase();
      let main;
      if (kind === 'channel') {
        const cat = item.category ? `<span class="owner-picker-option-cat">${esc(item.category)}</span>` : '';
        main = `${cat}<span class="owner-picker-option-name">#${esc(item.name || id)}</span>`;
      } else {
        main = `<span class="owner-role-dot" style="background:${esc(item.color || '#9a9fc9')}"></span><span class="owner-picker-option-name">@${esc(item.name || id)}</span>`;
      }
      parts.push(`<button type="button" class="owner-picker-option${id === selected ? ' is-selected' : ''}" data-option-value="${esc(id)}" data-option-label="${esc(label)}" data-option-search="${esc(search)}" role="option">
        <span class="owner-picker-option-main">${main}</span>
        <span class="owner-picker-option-id">${esc(id)}</span>
      </button>`);
    });
    parts.push('<div class="owner-picker-no-results" hidden>No matches found.</div>');
    list.innerHTML = parts.join('');
  }

  function openPicker(picker) {
    if (!picker) return;
    picker.classList.add('is-open');
    setPickerHost(picker, true);
    const toggle = picker.querySelector('[data-picker-toggle]');
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    const menu = picker.querySelector('.owner-picker-menu');
    if (menu) menu.hidden = false;
    renderPickerList(picker);
    const search = picker.querySelector('.owner-picker-search');
    if (search) { search.value = ''; search.focus(); }
  }

  function closePicker(picker) {
    if (!picker) return;
    picker.classList.remove('is-open');
    setPickerHost(picker, false);
    const toggle = picker.querySelector('[data-picker-toggle]');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    const menu = picker.querySelector('.owner-picker-menu');
    if (menu) menu.hidden = true;
  }

  function closeAllPickers(form, except) {
    if (!form) return;
    form.querySelectorAll('.owner-picker.is-open').forEach(p => { if (p !== except) closePicker(p); });
  }

  function selectPickerOption(picker, option) {
    const value = option.dataset.optionValue || '';
    const label = option.dataset.optionLabel || 'Not set';
    picker.dataset.pickerValue = value;
    const hidden = picker.querySelector('input[type="hidden"]');
    if (hidden) hidden.value = value;
    const labelEl = picker.querySelector('.owner-picker-label');
    if (labelEl) labelEl.textContent = value ? label : 'Not set';
    picker.classList.toggle('is-empty', !value);
    picker.querySelectorAll('.owner-picker-option').forEach(opt => {
      opt.classList.toggle('is-selected', opt === option);
    });
    closePicker(picker);
    const toggle = picker.querySelector('[data-picker-toggle]');
    if (toggle) toggle.focus();
  }

  function filterPickerOptions(picker, query) {
    const q = String(query || '').trim().toLowerCase();
    const list = picker.querySelector('.owner-picker-list');
    if (!list) return;
    let visible = 0;
    list.querySelectorAll('.owner-picker-option').forEach(opt => {
      const isClear = opt.classList.contains('is-clear');
      const hay = opt.dataset.optionSearch || '';
      const show = isClear ? !q : (!q || hay.includes(q));
      opt.hidden = !show;
      if (show && !isClear) visible += 1;
    });
    const none = list.querySelector('.owner-picker-no-results');
    if (none) none.hidden = !(q && visible === 0);
  }

  function roleChecklistHTML(selectedIds, opts = {}) {
    const selected = new Set((selectedIds || []).map(String));
    const roles = rolesData();
    const configAttrs = opts.configKey ? ` data-config-key="${esc(opts.configKey)}" data-config-type="multi-role"` : '';
    const listHtml = roles.length
      ? roles.map(r => {
        const search = `${r.name || ''} ${r.id}`.toLowerCase();
        return `<label class="owner-role-check" data-role-search="${esc(search)}">
            <input type="checkbox" value="${esc(r.id)}"${selected.has(String(r.id)) ? ' checked' : ''}>
            <span class="owner-role-dot" style="background:${esc(r.color || '#9a9fc9')}"></span>
            <span class="owner-role-check-name">@${esc(r.name || r.id)}</span>
          </label>`;
      }).join('')
      : '<p class="mod-muted">No roles found in this server.</p>';
    return `<div class="owner-role-checks"${configAttrs}>
      <div class="owner-role-checks-search">
        <i class="bi bi-search"></i>
        <input type="search" data-role-check-search placeholder="${esc(opts.placeholder || 'Search roles...')}" autocomplete="off" spellcheck="false">
      </div>
      <div class="owner-role-checks-list">${listHtml}</div>
      <div class="owner-role-checks-empty" hidden>No roles match your search.</div>
    </div>`;
  }

  function gifLimitRowHTML(item) {
    const roleId = item && item.role_id ? String(item.role_id) : '';
    const unlimited = !!item && item.limit === 'unlimited';
    const limit = unlimited ? '' : (item && item.limit != null ? String(item.limit) : '1');
    return `<div class="owner-limit-row" data-limit-row>
      <div class="owner-limit-role">${ownerPickerHTML('role', roleId, { clearable: false, compact: true })}</div>
      <input type="number" min="1" step="1" class="owner-limit-input" data-limit-value placeholder="Limit" value="${esc(limit)}" aria-label="Daily limit"${unlimited ? ' disabled' : ''}>
      <label class="owner-inline-check"><input type="checkbox" data-limit-unlimited${unlimited ? ' checked' : ''}><span>Unlimited</span></label>
      <button type="button" class="owner-icon-btn" data-remove-limit-row title="Remove limit" aria-label="Remove limit"><i class="bi bi-x-lg"></i></button>
    </div>`;
  }

  function gifLimitsEditorHTML(items) {
    return `<div class="owner-list-editor" data-config-key="gif_role_limits" data-config-type="gif-limits">
      <div class="owner-limit-rows" data-limit-rows>${(items || []).map(gifLimitRowHTML).join('')}</div>
      <button type="button" class="btn btn-ghost btn-sm" data-add-limit-row><i class="bi bi-plus-lg"></i> Add Role Limit</button>
    </div>`;
  }

  function linkRowHTML(item) {
    const linked = item && Array.isArray(item.linked) ? item.linked : [];
    return `<div class="owner-link-row" data-link-row>
      <div class="form-grid owner-link-grid">
        <div class="field">
          <label>When a member has this role</label>
          ${ownerPickerHTML('role', item && item.trigger ? item.trigger : '', { clearable: false, compact: true })}
        </div>
        <div class="field wide">
          <label>Also give these roles</label>
          ${roleChecklistHTML(linked, { placeholder: 'Search roles to link...' })}
        </div>
      </div>
      <button type="button" class="btn btn-ghost btn-sm owner-link-remove" data-remove-link-row><i class="bi bi-trash3"></i> Remove link</button>
    </div>`;
  }

  function linkRolesEditorHTML(items) {
    return `<div class="owner-list-editor" data-config-key="link_roles" data-config-type="link-roles">
      <div class="owner-link-rows" data-link-rows>${(items || []).length ? items.map(linkRowHTML).join('') : ''}</div>
      <button type="button" class="btn btn-ghost btn-sm" data-add-link-row><i class="bi bi-plus-lg"></i> Add Linked Role Rule</button>
    </div>`;
  }

  function configFieldHTML(f, values) {
    const val = values[f.key];
    const id = `own-cfg-${f.key}`;
    const help = f.help ? `<span class="field-hint">${esc(f.help)}</span>` : '';
    const searchText = `${f.label || ''} ${f.key || ''} ${f.alias || ''} ${f.help || ''}`.toLowerCase();
    const attrs = `data-config-field="${esc(f.key)}" data-config-search="${esc(searchText)}"`;
    if (f.type === 'toggle') {
      return `<div class="owner-config-field owner-config-field-toggle" ${attrs}>
        <label class="check-row owner-config-toggle" for="${esc(id)}">
          <input type="checkbox" id="${esc(id)}" data-config-key="${esc(f.key)}" data-config-type="bool"${val ? ' checked' : ''}>
          <span><strong><i class="bi ${f.icon || 'bi-toggle-on'}"></i> ${esc(f.label)}</strong>${help ? `<span class="field-hint">${esc(f.help)}</span>` : ''}</span>
        </label>
      </div>`;
    }
    if (f.type === 'channel' || f.type === 'role') {
      return `<div class="field owner-config-field${f.wide ? ' wide' : ''}" ${attrs}>
        <label><i class="bi ${f.icon || 'bi-hash'}"></i> ${esc(f.label)}</label>
        ${ownerPickerHTML(f.type, val || '', { key: f.key })}
        ${help}
      </div>`;
    }
    if (f.type === 'number') {
      return `<div class="field owner-config-field" ${attrs}>
        <label for="${esc(id)}"><i class="bi ${f.icon || 'bi-123'}"></i> ${esc(f.label)}</label>
        <input id="${esc(id)}" type="number" min="${esc(f.min ?? 0)}" max="${esc(f.max ?? 9999)}" value="${esc(val ?? f.default ?? 0)}" data-config-key="${esc(f.key)}" data-config-type="number">
        ${help}
      </div>`;
    }
    if (f.type === 'text') {
      return `<div class="field owner-config-field" ${attrs}>
        <label for="${esc(id)}"><i class="bi ${f.icon || 'bi-input-cursor-text'}"></i> ${esc(f.label)}</label>
        <input id="${esc(id)}" type="text" maxlength="${esc(f.maxLength || 64)}" value="${esc(val ?? '')}" placeholder="${esc(f.placeholder || '')}" data-config-key="${esc(f.key)}" data-config-type="text" autocomplete="off" spellcheck="false">
        ${help}
      </div>`;
    }
    if (f.type === 'multi-role') {
      return `<div class="field wide owner-config-field" ${attrs}>
        <label><i class="bi ${f.icon || 'bi-people'}"></i> ${esc(f.label)}</label>
        ${roleChecklistHTML(Array.isArray(val) ? val : [], { configKey: f.key, placeholder: 'Search roles...' })}
        ${help}
      </div>`;
    }
    if (f.type === 'gif-limits') {
      return `<div class="field wide owner-config-field" ${attrs}>
        <label><i class="bi ${f.icon || 'bi-speedometer2'}"></i> ${esc(f.label)}</label>
        ${gifLimitsEditorHTML(Array.isArray(val) ? val : [])}
        ${help}
      </div>`;
    }
    if (f.type === 'link-roles') {
      return `<div class="field wide owner-config-field" ${attrs}>
        <label><i class="bi ${f.icon || 'bi-link'}"></i> ${esc(f.label)}</label>
        ${linkRolesEditorHTML(Array.isArray(val) ? val : [])}
        ${help}
      </div>`;
    }
    return '';
  }

  function canonicalConfigValue(key, value) {
    if (key === 'snipe_roles') {
      return Array.isArray(value) ? value.map(String).sort() : value;
    }
    if (key === 'gif_role_limits') {
      return Array.isArray(value)
        ? value.map(item => ({
          role_id: String((item && item.role_id) || ''),
          limit: item && item.limit === 'unlimited' ? 'unlimited' : Number(item && item.limit),
        })).sort((a, b) => a.role_id.localeCompare(b.role_id))
        : value;
    }
    if (key === 'link_roles') {
      return Array.isArray(value)
        ? value.map(item => ({
          trigger: String((item && item.trigger) || ''),
          linked: ((item && item.linked) || []).map(String).sort(),
        })).sort((a, b) => a.trigger.localeCompare(b.trigger))
        : value;
    }
    return value;
  }

  function channelsTabHTML() {
    const values = (state.overview && state.overview.bot_config) || {};
    state.configSnapshot = JSON.parse(JSON.stringify(values));
    return `
      <form id="owner-channels-form" class="owner-channels-form" novalidate>
        <div class="owner-config-toolbar">
          <div class="owner-config-search">
            <i class="bi bi-search"></i>
            <input type="search" id="own-cfg-search" placeholder="Search settings (welcome, tag, booster, counting...)" autocomplete="off" spellcheck="false">
          </div>
          <div class="owner-config-toolbar-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="own-cfg-reset"><i class="bi bi-arrow-counterclockwise"></i> Reset Changes</button>
            <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save All Settings</button>
          </div>
        </div>
        <p class="owner-config-intro"><i class="bi bi-info-circle"></i> These values are read straight from the bot's own data files, so everything you already set up is shown here. Saving updates the bot right away.</p>
        ${OWNER_CONFIG_GROUPS.map(g => `
          <section class="card owner-card owner-config-section" data-config-section="${esc(g.id)}" data-section-search="${esc((g.title + ' ' + g.help + ' ' + g.fields.map(f => f.label + ' ' + (f.alias || '')).join(' ')).toLowerCase())}">
            <div class="owner-card-head owner-card-head-wide">
              <h3><i class="bi ${g.icon}"></i> ${esc(g.title)}</h3>
              <span class="owner-muted">${g.fields.length} setting${g.fields.length === 1 ? '' : 's'}</span>
            </div>
            <p class="section-help">${esc(g.help)}</p>
            <div class="form-grid owner-config-grid">
              ${g.fields.map(f => configFieldHTML(f, values)).join('')}
            </div>
          </section>`).join('')}
        <div class="owner-config-no-results" id="own-cfg-no-results" hidden><i class="bi bi-search"></i> No settings match your search.</div>
        <div class="owner-config-savebar">
          <span class="owner-config-save-note"><i class="bi bi-shield-check"></i> Changes are saved to the bot's data files.</span>
          <button type="submit" class="btn btn-primary btn-sm"><i class="bi bi-check2"></i> Save All Settings</button>
        </div>
      </form>`;
  }

  function collectConfigBody(form) {
    const body = {};
    form.querySelectorAll('[data-config-key]').forEach(el => {
      const key = el.dataset.configKey;
      const type = el.dataset.configType || 'text';
      if (!key) return;
      if (type === 'bool') {
        body[key] = !!el.checked;
      } else if (type === 'number') {
        body[key] = el.value === '' ? null : Number(el.value);
      } else if (type === 'multi-role') {
        body[key] = [...el.querySelectorAll('.owner-role-checks-list input[type="checkbox"]:checked')].map(cb => cb.value);
      } else if (type === 'gif-limits') {
        body[key] = [...el.querySelectorAll('[data-limit-row]')].map(row => {
          const roleId = (row.querySelector('[data-row-role]') || {}).value || '';
          const unlimitedEl = row.querySelector('[data-limit-unlimited]');
          const unrestricted = !!(unlimitedEl && unlimitedEl.checked);
          const limitInput = row.querySelector('[data-limit-value]');
          let limit = unrestricted ? 'unlimited' : Number((limitInput && limitInput.value) || 0);
          if (!unrestricted && (!Number.isFinite(limit) || limit < 1)) limit = 1;
          return { role_id: roleId, limit };
        }).filter(item => !!item.role_id);
      } else if (type === 'link-roles') {
        body[key] = [...el.querySelectorAll('[data-link-row]')].map(row => {
          const trigger = (row.querySelector('[data-row-role]') || {}).value || '';
          const linked = [...row.querySelectorAll('.owner-role-checks-list input[type="checkbox"]:checked')]
            .map(cb => cb.value).filter(id => id && id !== trigger);
          return { trigger, linked };
        }).filter(item => !!item.trigger && item.linked.length > 0);
      } else if (type === 'channel' || type === 'role') {
        body[key] = el.value ? String(el.value) : null;
      } else {
        body[key] = String(el.value || '').trim();
      }
    });
    return body;
  }

  function filterConfigSections(form, query) {
    const q = String(query || '').trim().toLowerCase();
    let visibleTotal = 0;
    form.querySelectorAll('.owner-config-section').forEach(section => {
      const sectionMatch = !!q && (section.dataset.sectionSearch || '').includes(q);
      let visibleFields = 0;
      section.querySelectorAll('[data-config-field]').forEach(field => {
        const show = !q || sectionMatch || (field.dataset.configSearch || '').includes(q);
        field.hidden = !show;
        if (show) visibleFields += 1;
      });
      section.hidden = visibleFields === 0;
      visibleTotal += visibleFields;
    });
    const none = form.querySelector('#own-cfg-no-results');
    if (none) none.hidden = visibleTotal !== 0;
  }

  function bindChannelsEvents() {
    const form = tabBody.querySelector('#owner-channels-form');
    if (!form) return;

    const onDocClick = (e) => {
      if (!form.isConnected) {
        document.removeEventListener('click', onDocClick);
        state.cleanupChannels = null;
        return;
      }
      if (!e.target.closest || !e.target.closest('.owner-picker')) closeAllPickers(form);
    };
    document.addEventListener('click', onDocClick);
    state.cleanupChannels = () => document.removeEventListener('click', onDocClick);

    form.addEventListener('click', (e) => {
      const toggle = e.target.closest('[data-picker-toggle]');
      if (toggle) {
        const picker = toggle.closest('.owner-picker');
        const wasOpen = picker.classList.contains('is-open');
        closeAllPickers(form);
        if (!wasOpen) openPicker(picker);
        return;
      }
      const option = e.target.closest('.owner-picker-option');
      if (option) {
        selectPickerOption(option.closest('.owner-picker'), option);
        return;
      }
      if (e.target.closest('[data-add-limit-row]')) {
        const rows = form.querySelector('[data-limit-rows]');
        if (rows) {
          const wrap = document.createElement('div');
          wrap.innerHTML = gifLimitRowHTML(null);
          rows.appendChild(wrap.firstElementChild);
        }
        return;
      }
      if (e.target.closest('[data-remove-limit-row]')) {
        const row = e.target.closest('[data-limit-row]');
        if (row) row.remove();
        return;
      }
      if (e.target.closest('[data-add-link-row]')) {
        const rows = form.querySelector('[data-link-rows]');
        if (rows) {
          const wrap = document.createElement('div');
          wrap.innerHTML = linkRowHTML(null);
          rows.appendChild(wrap.firstElementChild);
        }
        return;
      }
      if (e.target.closest('[data-remove-link-row]')) {
        const row = e.target.closest('[data-link-row]');
        if (row) row.remove();
      }
    });

    form.addEventListener('input', (e) => {
      const search = e.target.closest('.owner-picker-search');
      if (search) {
        filterPickerOptions(search.closest('.owner-picker'), search.value);
        return;
      }
      const roleSearch = e.target.closest('[data-role-check-search]');
      if (roleSearch) {
        const box = roleSearch.closest('.owner-role-checks');
        const q = roleSearch.value.trim().toLowerCase();
        let visible = 0;
        box.querySelectorAll('.owner-role-check').forEach(label => {
          const show = !q || (label.dataset.roleSearch || '').includes(q);
          label.hidden = !show;
          if (show) visible += 1;
        });
        const empty = box.querySelector('.owner-role-checks-empty');
        if (empty) empty.hidden = !(q && visible === 0);
        return;
      }
      if (e.target && e.target.id === 'own-cfg-search') {
        filterConfigSections(form, e.target.value);
      }
    });

    form.addEventListener('change', (e) => {
      if (e.target.matches('[data-limit-unlimited]')) {
        const row = e.target.closest('[data-limit-row]');
        const input = row ? row.querySelector('[data-limit-value]') : null;
        if (input) {
          input.disabled = e.target.checked;
          if (e.target.checked) input.value = '';
          else if (!input.value) input.value = '1';
        }
      }
    });

    form.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const open = form.querySelector('.owner-picker.is-open');
        if (open) {
          const toggle = open.querySelector('[data-picker-toggle]');
          closeAllPickers(form);
          if (toggle) toggle.focus();
          return;
        }
      }
      if (e.key === 'ArrowDown' && e.target.matches('[data-picker-toggle]')) {
        e.preventDefault();
        const picker = e.target.closest('.owner-picker');
        closeAllPickers(form);
        openPicker(picker);
      }
      if (e.key === 'ArrowDown' && e.target.matches('.owner-picker-search')) {
        e.preventDefault();
        const picker = e.target.closest('.owner-picker');
        const first = [...picker.querySelectorAll('.owner-picker-option')].find(opt => !opt.hidden);
        if (first) first.focus();
      }
    });

    const resetBtn = form.querySelector('#own-cfg-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (state.tab === 'channels') paintTab();
        showNotification('Changes reset.', 'info');
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const current = collectConfigBody(form);
      const snapshot = state.configSnapshot || {};
      const body = {};
      Object.keys(current).forEach(key => {
        const nextValue = canonicalConfigValue(key, current[key]);
        const prevValue = canonicalConfigValue(key, snapshot[key]);
        if (JSON.stringify(nextValue) !== JSON.stringify(prevValue)) body[key] = current[key];
      });
      if (Object.keys(body).length === 0) {
        showNotification('Nothing changed yet.', 'info');
        return;
      }
      const buttons = [...form.querySelectorAll('button[type="submit"]')];
      const originals = buttons.map(btn => btn.innerHTML);
      buttons.forEach(btn => {
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
      });
      try {
        const data = await api('PUT', '/api/owner/config', body);
        if (state.overview) {
          state.overview.bot_config = data.bot_config || {};
          if (data.settings) state.overview.settings = data.settings;
        }
        showNotification(data.message || 'Bot settings saved!', 'success');
        if (state.tab === 'channels') paintTab();
      } catch (err) {
        showNotification(err.message || 'Could not save the settings.', 'error');
        buttons.forEach((btn, idx) => {
          btn.disabled = false;
          btn.innerHTML = originals[idx];
        });
      }
    });
  }

  // ---- Giveaways tab -------------------------------------------------------

  function clearGwTimer() {
    if (state.gwTimer) {
      removePageTimer(state.gwTimer);
      state.gwTimer = null;
    }
  }

  function gwHostsHTML(gw) {
    const hosts = gw.hosts || [];
    const required = gw.required_role_ids || [];
    const luck = Object.entries(gw.luck_roles || {});
    const parts = [];
    if (hosts.length) {
      parts.push(`<span class="owner-gw-meta-item"><span class="owner-meta-label">Hosted by</span> ${hosts.map(h => userPillHTML(h)).join(' ')}</span>`);
    }
    if (required.length) {
      parts.push(`<span class="owner-gw-meta-item"><span class="owner-meta-label">Required</span> ${required.map(r => `<span class="role-badge">${esc(roleName(r))}</span>`).join(' ')}</span>`);
    }
    if (luck.length) {
      parts.push(`<span class="owner-gw-meta-item"><span class="owner-meta-label">Luck boost</span> ${luck.map(([rid, mult]) => `<span class="role-badge">${esc(roleName(rid))} ×${esc(mult)}</span>`).join(' ')}</span>`);
    }
    return parts.join('');
  }

  function activeGiveawayCardHTML(gw) {
    const endMs = gw.end_timestamp ? Math.round(Number(gw.end_timestamp) * 1000) : NaN;
    const editing = state.gwEditId === gw.id;
    const winnersCount = Math.max(1, Number(gw.winners_count) || 1);
    return `<article class="card owner-gw-card" data-gw-id="${esc(gw.id)}">
      <div class="owner-gw-main">
        <div class="owner-gw-top">
          <h4><i class="bi bi-gift"></i> ${esc(gw.prize || 'Giveaway')}</h4>
          <span class="owner-tag is-live">Active</span>
        </div>
        ${gw.description ? `<p class="owner-gw-desc">${esc(gw.description)}</p>` : ''}
        <div class="owner-gw-meta">
          <span class="owner-gw-meta-item"><i class="bi bi-hash"></i> ${esc(gw.channel_name || gw.channel_id || 'channel')}</span>
          <span class="owner-gw-meta-item"><i class="bi bi-people"></i> ${Number(gw.entries_count || 0)} entries</span>
          <span class="owner-gw-meta-item"><i class="bi bi-trophy"></i> ${winnersCount} winner${winnersCount === 1 ? '' : 's'}</span>
          ${isFinite(endMs) ? `<span class="owner-gw-meta-item"><i class="bi bi-clock"></i> ends ${esc(fmtDateTime(gw.end_time))} (<span data-countdown-to="${endMs}" data-past="Ending soon">-</span>)</span>` : ''}
        </div>
        <div class="owner-gw-meta">${gwHostsHTML(gw)}</div>
        ${gw.message_url ? `<a class="owner-link" href="${esc(secureUrl(gw.message_url))}" target="_blank" rel="noreferrer"><i class="bi bi-discord"></i> Open giveaway message</a>` : ''}
      </div>
      <div class="owner-gw-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-gw-edit="${esc(gw.id)}"><i class="bi bi-pencil"></i> ${editing ? 'Close Edit' : 'Edit'}</button>
        <span class="owner-action-slot" data-gw-end-slot="${esc(gw.id)}">
          <button type="button" class="btn btn-danger btn-sm" data-gw-end="${esc(gw.id)}"><i class="bi bi-flag"></i> End Now</button>
        </span>
      </div>
      ${editing ? giveawayEditFormHTML(gw) : ''}
    </article>`;
  }

  function endedGiveawayCardHTML(gw) {
    const winners = gw.winners || [];
    return `<article class="card owner-gw-card is-ended" data-gw-id="${esc(gw.id)}">
      <div class="owner-gw-main">
        <div class="owner-gw-top">
          <h4><i class="bi bi-gift"></i> ${esc(gw.prize || 'Giveaway')}</h4>
          <span class="owner-tag is-ended">Ended</span>
        </div>
        <div class="owner-gw-meta">
          <span class="owner-gw-meta-item"><i class="bi bi-hash"></i> ${esc(gw.channel_name || gw.channel_id || 'channel')}</span>
          <span class="owner-gw-meta-item"><i class="bi bi-people"></i> ${Number(gw.entries_count || 0)} entries</span>
          ${gw.end_time ? `<span class="owner-gw-meta-item"><i class="bi bi-clock"></i> ended ${esc(fmtDateTime(gw.end_time))}</span>` : ''}
        </div>
        <div class="owner-gw-winners">
          <span class="owner-meta-label">Winners</span>
          ${winners.length ? winners.map(w => userPillHTML(w, { winner: true })).join(' ') : '<span class="owner-muted">No winners</span>'}
        </div>
        <div class="owner-gw-meta">${gwHostsHTML(gw)}</div>
        ${gw.message_url ? `<a class="owner-link" href="${esc(secureUrl(gw.message_url))}" target="_blank" rel="noreferrer"><i class="bi bi-discord"></i> Open giveaway message</a>` : ''}
      </div>
      <div class="owner-gw-actions">
        <span class="owner-action-slot" data-gw-reroll-slot="${esc(gw.id)}">
          <button type="button" class="btn btn-ghost btn-sm" data-gw-reroll="${esc(gw.id)}"><i class="bi bi-shuffle"></i> Reroll Winners</button>
        </span>
        <span class="owner-action-slot" data-gw-delete-slot="${esc(gw.id)}">
          <button type="button" class="btn btn-danger btn-sm" data-gw-delete="${esc(gw.id)}" title="Delete this past giveaway" aria-label="Delete past giveaway: ${esc(gw.prize || 'Giveaway')}"><i class="bi bi-trash"></i> Delete</button>
        </span>
      </div>
    </article>`;
  }

  function giveawaysTabHTML() {
    if (state.gwLoading && !state.giveaways) return loadingPanelHTML('Loading giveaways...');
    if (state.gwError && !state.giveaways) return errorPanelHTML('Could not load giveaways', state.gwError, 'owner-gw-retry');
    const data = state.giveaways || { active: [], ended: [], blacklist: [] };
    const active = data.active || [];
    const ended = data.ended || [];
    const blacklist = data.blacklist || [];
    return `
      <div class="owner-gw-toolbar">
        <div class="owner-gw-stats">
          <span class="owner-chip"><i class="bi bi-gift"></i><span class="owner-chip-label">Active</span><strong class="owner-chip-value">${active.length}</strong></span>
          <span class="owner-chip"><i class="bi bi-flag"></i><span class="owner-chip-label">Ended</span><strong class="owner-chip-value">${ended.length}</strong></span>
          <span class="owner-chip"><i class="bi bi-slash-circle"></i><span class="owner-chip-label">Blacklisted</span><strong class="owner-chip-value">${blacklist.length}</strong></span>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="owner-gw-refresh"><i class="bi bi-arrow-repeat"></i> Refresh</button>
      </div>
      ${state.gwError ? `<div class="owner-banner is-warn"><i class="bi bi-exclamation-triangle"></i><span>${esc(state.gwError)}</span></div>` : ''}
      <section class="owner-gw-section">
        <div class="owner-gw-section-head">
          <h3><i class="bi bi-lightning-charge"></i> Active Giveaways</h3>
          <span class="community-section-count">${active.length} active</span>
        </div>
        ${active.length
        ? `<div class="owner-gw-list">${active.map(activeGiveawayCardHTML).join('')}</div>`
        : `<div class="card owner-empty"><i class="bi bi-gift"></i><p>No active giveaways right now. Start one in Discord with <code>/giveaway</code> and it will show up here.</p></div>`}
      </section>
      <section class="owner-gw-section">
        <div class="owner-gw-section-head">
          <h3><i class="bi bi-clock-history"></i> Ended Giveaways</h3>
          <span class="community-section-count">${ended.length} shown</span>
        </div>
        ${ended.length
        ? `<div class="owner-gw-list">${ended.map(endedGiveawayCardHTML).join('')}</div>`
        : `<div class="card owner-empty"><i class="bi bi-flag"></i><p>No ended giveaways yet.</p></div>`}
      </section>
      <section class="card owner-card owner-blacklist-card">
        <h3><i class="bi bi-slash-circle"></i> Giveaway Blacklist</h3>
        <p class="section-help">Blacklisted members can't enter giveaways, and they get removed from active giveaways right away.</p>
        <form id="gw-blacklist-form" class="owner-blacklist-form" novalidate>
          <input id="gw-blacklist-input" type="text" maxlength="64" placeholder="Discord user ID or @mention" aria-label="Discord user ID">
          <span class="owner-action-slot" id="gw-blacklist-add-slot">
            <button type="submit" class="btn btn-danger btn-sm"><i class="bi bi-slash-circle"></i> Add to Blacklist</button>
          </span>
        </form>
        ${blacklist.length
        ? `<div class="owner-blacklist-list">${blacklist.map(uid => `
            <div class="owner-blacklist-item" data-bl-user="${esc(uid)}">
              <span class="owner-blacklist-id"><i class="bi bi-person-x"></i> ${esc(uid)}</span>
              <span class="owner-action-slot" data-bl-remove-slot="${esc(uid)}">
                <button type="button" class="btn btn-ghost btn-sm" data-bl-remove="${esc(uid)}"><i class="bi bi-x-lg"></i> Remove</button>
              </span>
            </div>`).join('')}</div>`
        : '<p class="owner-muted owner-blacklist-empty">Nobody is blacklisted.</p>'}
      </section>`;
  }

  function paintGiveaways() {
    if (state.tab !== 'giveaways' || !tabBody.isConnected) return;
    clearGwTimer();
    tabBody.innerHTML = giveawaysTabHTML();
    const onExpire = () => {
      if (state.gwEditId || !tabBody.isConnected) return;
      if (tabBody.querySelector('.owner-confirm')) return;
      const now = Date.now();
      if (now - state.gwExpireReloadAt < 10000) return;
      state.gwExpireReloadAt = now;
      loadGiveaways();
    };
    tickCountdowns(tabBody, onExpire);
    if (state.giveaways && (state.giveaways.active || []).some(g => g.end_timestamp)) {
      state.gwTimer = addPageTimer(() => tickCountdowns(tabBody, onExpire), 1000);
    }
    bindGiveawayEvents();
  }

  async function loadGiveaways() {
    state.gwLoading = true;
    state.gwError = null;
    try {
      const data = await api('GET', '/api/owner/giveaways');
      state.giveaways = data;
      state.gwLoading = false;
      if (state.overview && state.overview.bot) {
        state.overview.bot.giveaways_active = (data.active || []).length;
        state.overview.bot.giveaways_ended = (data.ended || []).length;
        updateStatusStrip();
      }
    } catch (err) {
      state.gwLoading = false;
      state.gwError = err.message || 'Could not load giveaways.';
    }
    if (state.tab === 'giveaways' && container.isConnected) paintGiveaways();
  }

  function bindGiveawayEvents() {
    const refresh = tabBody.querySelector('#owner-gw-refresh');
    if (refresh) refresh.addEventListener('click', () => loadGiveaways());
    const retry = tabBody.querySelector('#owner-gw-retry');
    if (retry) retry.addEventListener('click', () => {
      state.gwError = null;
      state.gwLoading = true;
      paintGiveaways();
      loadGiveaways();
    });

    tabBody.querySelectorAll('[data-gw-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gid = btn.dataset.gwEdit;
        state.gwEditId = state.gwEditId === gid ? null : gid;
        paintGiveaways();
      });
    });
    tabBody.querySelectorAll('[data-gw-edit-cancel]').forEach(btn => {
      btn.addEventListener('click', () => { state.gwEditId = null; paintGiveaways(); });
    });

    tabBody.querySelectorAll('[data-gw-edit-form]').forEach(form => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const gid = form.dataset.gwEditForm;
        const val = key => {
          const el = form.querySelector(`[data-edit="${key}"]`);
          return el ? el.value : '';
        };
        const body = {
          prize: val('prize'),
          description: val('description'),
          winners_count: Number(val('winners_count') || 1),
          extend_minutes: Number(val('extend_minutes') || 0),
          image_url: val('image_url'),
        };
        const btn = form.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Saving...';
        try {
          const data = await api('PUT', `/api/owner/giveaways/${encodeURIComponent(gid)}`, body);
          showNotification(data.message || 'Giveaway updated!', 'success');
          if (data.message_updated === false) {
            showNotification('Saved, but the Discord message could not be updated.', 'info');
          }
          state.gwEditId = null;
          await loadGiveaways();
        } catch (err) {
          showNotification(err.message || 'Could not update the giveaway.', 'error');
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    });

    tabBody.querySelectorAll('[data-gw-end]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gid = btn.dataset.gwEnd;
        const slot = btn.closest('.owner-action-slot');
        armConfirm(slot, {
          question: 'End this giveaway now and pick winners?',
          confirmLabel: 'Yes, end it',
          run: async () => {
            try {
              const data = await api('POST', `/api/owner/giveaways/${encodeURIComponent(gid)}/end`);
              showNotification(data.message || 'Giveaway ended!', 'success');
              await loadGiveaways();
              return true;
            } catch (err) {
              showNotification(err.message || 'Could not end the giveaway.', 'error');
              return false;
            }
          },
          restore: () => paintGiveaways(),
        });
      });
    });

    tabBody.querySelectorAll('[data-gw-reroll]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gid = btn.dataset.gwReroll;
        const slot = btn.closest('.owner-action-slot');
        slot.dataset.armed = '1';
        slot.innerHTML = `<span class="owner-confirm">
          <span class="owner-confirm-q"><i class="bi bi-shuffle"></i> How many winners?</span>
          <input type="number" min="1" max="50" class="owner-confirm-input" data-reroll-count placeholder="Default" aria-label="Number of winners">
          <button type="button" class="btn btn-primary btn-sm" data-confirm-yes>Reroll</button>
          <button type="button" class="btn btn-ghost btn-sm" data-confirm-no>Cancel</button>
        </span>`;
        slot.querySelector('[data-confirm-no]').addEventListener('click', () => paintGiveaways());
        slot.querySelector('[data-confirm-yes]').addEventListener('click', async (e) => {
          const yes = e.currentTarget;
          const countEl = slot.querySelector('[data-reroll-count]');
          const raw = countEl ? countEl.value.trim() : '';
          let count = null;
          if (raw !== '') {
            const n = Number(raw);
            if (!Number.isInteger(n) || n < 1 || n > 50) {
              showNotification('Enter a whole number between 1 and 50, or leave it blank for the default.', 'error');
              return;
            }
            count = n;
          }
          yes.disabled = true;
          yes.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Rerolling...';
          try {
            const data = await api('POST', `/api/owner/giveaways/${encodeURIComponent(gid)}/reroll`, { count });
            showNotification(data.message || 'Winners rerolled!', 'success');
            await loadGiveaways();
          } catch (err) {
            showNotification(err.message || 'Could not reroll winners.', 'error');
            paintGiveaways();
          }
        });
      });
    });

    tabBody.querySelectorAll('[data-gw-delete]').forEach(btn => {
      btn.addEventListener('click', () => {
        const gid = btn.dataset.gwDelete;
        const slot = btn.closest('.owner-action-slot');
        armConfirm(slot, {
          question: 'Delete this past giveaway? Its Discord message stays in Discord.',
          confirmLabel: 'Yes, delete',
          run: async () => {
            try {
              const data = await api('DELETE', `/api/owner/giveaways/${encodeURIComponent(gid)}`);
              showNotification(data.message || 'Ended giveaway deleted.', 'success');
              await loadGiveaways();
              return true;
            } catch (err) {
              showNotification(err.message || 'Could not delete the giveaway.', 'error');
              return false;
            }
          },
          restore: () => paintGiveaways(),
        });
      });
    });

    const blForm = tabBody.querySelector('#gw-blacklist-form');
    if (blForm) {
      blForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = tabBody.querySelector('#gw-blacklist-input');
        const raw = input ? input.value.trim() : '';
        const digits = raw.match(/\d+/g);
        const uid = digits ? digits[digits.length - 1] : '';
        if (!uid) {
          showNotification('Enter a valid Discord user ID.', 'error');
          return;
        }
        const slot = tabBody.querySelector('#gw-blacklist-add-slot');
        armConfirm(slot, {
          question: `Blacklist user ${uid}? They'll be removed from active giveaways.`,
          confirmLabel: 'Yes, blacklist',
          run: async () => {
            try {
              const data = await api('PUT', '/api/owner/giveaways/blacklist', { user_id: uid, blacklisted: true });
              showNotification(data.message || 'User blacklisted.', 'success');
              await loadGiveaways();
              return true;
            } catch (err) {
              showNotification(err.message || 'Could not blacklist that user.', 'error');
              return false;
            }
          },
          restore: () => paintGiveaways(),
        });
      });
    }

    tabBody.querySelectorAll('[data-bl-remove]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.blRemove;
        const slot = btn.closest('.owner-action-slot');
        armConfirm(slot, {
          question: `Remove ${uid} from the blacklist?`,
          confirmLabel: 'Yes, remove',
          run: async () => {
            try {
              const data = await api('PUT', '/api/owner/giveaways/blacklist', { user_id: uid, blacklisted: false });
              showNotification(data.message || 'Removed from the blacklist.', 'success');
              await loadGiveaways();
              return true;
            } catch (err) {
              showNotification(err.message || 'Could not remove that user.', 'error');
              return false;
            }
          },
          restore: () => paintGiveaways(),
        });
      });
    });
  }

  // ---- Audit Log tab -------------------------------------------------------

  function auditTabHTML() {
    if (state.auditLoading && !state.audit) return loadingPanelHTML('Loading audit log...');
    if (state.auditError && !state.audit) return errorPanelHTML('Could not load the audit log', state.auditError, 'owner-audit-retry');
    const entries = state.audit ? state.audit.entries || [] : [];
    const total = state.audit ? state.audit.total || 0 : 0;
    const opt = (value, label) => `<option value="${esc(value)}"${state.auditFilter === value ? ' selected' : ''}>${esc(label)}</option>`;
    return `
      <div class="owner-audit-toolbar">
        <div class="field owner-audit-filter">
          <label for="owner-audit-filter"><i class="bi bi-funnel"></i> Show</label>
          <select id="owner-audit-filter">
            ${opt('', 'All actions')}
            ${opt('announcement', 'Announcements')}
            ${opt('bot.', 'Bot stop / resume')}
            ${opt('presence', 'Bot status changes')}
            ${opt('giveaway.', 'Giveaways')}
            ${opt('settings', 'Channel settings')}
          </select>
        </div>
        <span class="owner-muted owner-audit-count" id="owner-audit-count">${entries.length ? `Showing ${entries.length} of ${total}` : ''}</span>
        <button type="button" class="btn btn-ghost btn-sm" id="owner-audit-refresh"><i class="bi bi-arrow-repeat"></i> Refresh</button>
      </div>
      ${state.auditError ? `<div class="owner-banner is-warn"><i class="bi bi-exclamation-triangle"></i><span>${esc(state.auditError)}</span></div>` : ''}
      <div class="card owner-card owner-audit-card">
        ${entries.length
        ? `<div class="owner-audit-list">${entries.map(ownerAuditEntryHTML).join('')}</div>`
        : '<div class="owner-empty"><i class="bi bi-journal-text"></i><p>No actions logged yet. Everything you do in the owner panel shows up here.</p></div>'}
        ${entries.length && entries.length < total
        ? '<div class="owner-audit-more"><button type="button" class="btn btn-ghost btn-sm" id="owner-audit-more"><i class="bi bi-chevron-down"></i> Load More</button></div>'
        : ''}
      </div>`;
  }

  function paintAudit() {
    if (state.tab !== 'audit' || !tabBody.isConnected) return;
    tabBody.innerHTML = auditTabHTML();
    bindAuditEvents();
  }

  async function loadAudit(opts = {}) {
    const append = !!opts.append;
    const offset = append && state.audit ? state.audit.entries.length : 0;
    state.auditError = null;
    try {
      const params = new URLSearchParams({ limit: '50', offset: String(offset) });
      if (state.auditFilter) params.set('action', state.auditFilter);
      const data = await api('GET', `/api/owner/audit?${params.toString()}`);
      if (append && state.audit) {
        state.audit.entries = state.audit.entries.concat(data.entries || []);
        state.audit.total = data.total || 0;
      } else {
        state.audit = { entries: data.entries || [], total: data.total || 0 };
      }
    } catch (err) {
      state.auditError = err.message || 'Could not load the audit log.';
      if (!append) state.audit = null;
    }
    state.auditLoading = false;
    if (state.tab === 'audit') paintAudit();
  }

  function bindAuditEvents() {
    const filter = tabBody.querySelector('#owner-audit-filter');
    if (filter) {
      filter.addEventListener('change', () => {
        state.auditFilter = filter.value;
        state.audit = null;
        state.auditLoading = true;
        paintAudit();
        loadAudit();
      });
    }
    const refresh = tabBody.querySelector('#owner-audit-refresh');
    if (refresh) refresh.addEventListener('click', () => loadAudit());
    const retry = tabBody.querySelector('#owner-audit-retry');
    if (retry) {
      retry.addEventListener('click', () => {
        state.audit = null;
        state.auditLoading = true;
        paintAudit();
        loadAudit();
      });
    }
    const more = tabBody.querySelector('#owner-audit-more');
    if (more) {
      more.addEventListener('click', async () => {
        more.disabled = true;
        more.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Loading...';
        await loadAudit({ append: true });
      });
    }
  }

  // ---- tab switching + overview refresh ------------------------------------

  const tabButtons = [...container.querySelectorAll('[data-owner-tab]')];

  function paintTab() {
    if (!tabBody || !tabBody.isConnected) return;
    clearGwTimer();
    if (state.cleanupChannels) {
      try { state.cleanupChannels(); } catch (_) { }
      state.cleanupChannels = null;
    }
    tabButtons.forEach(btn => {
      const active = btn.dataset.ownerTab === state.tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    });
    if (state.tab === 'bot') {
      tabBody.innerHTML = botTabHTML();
      bindBotEvents();
    } else if (state.tab === 'messages') {
      tabBody.innerHTML = announceTabHTML();
      bindAnnounceEvents();
      updateAnnouncePreview();
    } else if (state.tab === 'channels') {
      tabBody.innerHTML = channelsTabHTML();
      bindChannelsEvents();
    } else if (state.tab === 'giveaways') {
      state.gwEditId = null;
      state.gwError = null;
      state.gwLoading = true;
      paintGiveaways();
      loadGiveaways();
    } else if (state.tab === 'audit') {
      state.auditError = null;
      state.auditLoading = true;
      paintAudit();
      loadAudit();
    }
  }

  function switchTab(id) {
    if (!OWNER_TABS.some(t => t.id === id) || state.tab === id) return;
    state.tab = id;
    paintTab();
  }

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.ownerTab));
    btn.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      let next = idx;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabButtons.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabButtons.length - 1;
      tabButtons[next].focus();
      switchTab(tabButtons[next].dataset.ownerTab);
    });
  });

  async function refreshOverview(silent) {
    try {
      const data = await api('GET', '/api/owner/overview');
      if (!container.isConnected) return false;
      state.overview = data;
      updateStatusStrip();
      if (state.tab === 'bot') updateBotLiveWidgets();
      return true;
    } catch (err) {
      if (!silent) showNotification(err.message || 'Could not refresh the owner panel.', 'error');
      return false;
    }
  }

  const refreshBtn = container.querySelector('#owner-refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      const original = refreshBtn.innerHTML;
      refreshBtn.disabled = true;
      refreshBtn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Refreshing...';
      const ok = await refreshOverview(false);
      if (ok && container.isConnected) {
        if (state.tab === 'giveaways') await loadGiveaways();
        else if (state.tab === 'audit') await loadAudit();
        else if (state.tab === 'bot' || state.tab === 'channels') paintTab();
        showNotification('Owner panel refreshed.', 'success');
      }
      refreshBtn.disabled = false;
      refreshBtn.innerHTML = original;
    });
  }

  updateStatusStrip();
  paintTab();
  addPageTimer(() => refreshOverview(true), 20000);
}

// -- PHASE 4: MOD PANEL ---------------------------------------

const MOD_TABS = [
  { id: 'overview', label: 'Overview', icon: 'bi-speedometer2' },
  { id: 'members', label: 'Members', icon: 'bi-people' },
  { id: 'warnings', label: 'Warnings', icon: 'bi-exclamation-triangle' },
  { id: 'timeout', label: 'Timeouts', icon: 'bi-clock' },
  { id: 'ban', label: 'Ban / Unban', icon: 'bi-person-slash' },
  { id: 'clear', label: 'Clear Messages', icon: 'bi-trash' },
  { id: 'nickname', label: 'Nicknames', icon: 'bi-pencil-square' },
  { id: 'afk', label: 'AFK', icon: 'bi-moon' },
];

const MOD_PERM_LABELS = {
  warn: 'Warn Members',
  timeout: 'Timeout Members',
  kick: 'Kick Members',
  ban: 'Ban Members',
  unban: 'Ban Members',
  clear: 'Manage Messages',
  nickname: 'Manage Nicknames',
  afk: 'Manage Messages',
};

function modPermLabel(perm) {
  return MOD_PERM_LABELS[perm] || perm;
}

function modStatusDot(status) {
  const s = ['online', 'idle', 'dnd', 'offline', 'invisible'].includes(status) ? status : 'offline';
  return `<span class="mod-dot is-${s}" title="${esc(modStatusLabel(s))}"></span>`;
}

function modStatusLabel(status) {
  const L = { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', invisible: 'Invisible', offline: 'Offline' };
  return L[status] || 'Offline';
}

function modDurationText(seconds) {
  if (!seconds) return '-';
  const total = Math.max(0, Math.floor(Number(seconds)));
  const parts = [];
  const days = Math.floor(total / 86400);
  total -= days * 86400;
  const hours = Math.floor(total / 3600);
  total -= hours * 3600;
  const mins = Math.floor(total / 60);
  total -= mins * 60;
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (total > 0 || parts.length === 0) parts.push(`${total}s`);
  return parts.join(' ');
}

function modChannelOptionsHTML(channels, selected) {
  const sel = selected ? String(selected) : '';
  return '<option value="">- Select channel -</option>' + (channels || []).map(c =>
    `<option value="${esc(c.id)}"${String(c.id) === sel ? ' selected' : ''}>${esc(c.name || c.id)}</option>`
  ).join('');
}

function modMemberPill(user, opts = {}) {
  const cls = ['mod-user-chip'];
  if (user.known === false) cls.push('is-unknown');
  if (opts.winner) cls.push('is-winner');
  return `<span class="${cls.join(' ')}">
    <img src="${esc(userAvatarUrl(user))}" alt="" class="mod-user-avatar" loading="lazy">
    <span class="mod-user-name">${esc(userDisplayName(user))}</span>
  </span>`;
}

function modWarningHTML(w, allowRemove = true) {
  const mod = w.moderator || {};
  return `<div class="mod-warning-item">
    <div class="mod-warning-head">
      <span class="mod-warning-number">#${esc(w.number)}</span>
      <span class="mod-warning-mod">${esc(w.moderator_name || 'Unknown')}</span>
      <span class="mod-warning-time">${esc(fmtDateTime(w.timestamp))}</span>
    </div>
    <p class="mod-warning-reason">${esc(w.reason || 'No reason provided')}</p>
    ${w.source ? `<span class="mod-warning-source">${esc(w.source)}</span>` : ''}
    ${allowRemove ? `
    <div class="mod-warning-actions">
      <button type="button" class="btn btn-ghost btn-sm mod-action-warn-remove" data-mod-action-warn-remove="${esc(w.number)}" title="Remove this warning"><i class="bi bi-trash"></i> Remove Warning</button>
      <span class="mod-action-slot mod-warning-slot"></span>
    </div>` : ''}
  </div>`;
}

function modMemberSummaryHTML(m, modCaps) {
  const staffRoles = (m.staff_roles || []).map(r => roleBadgeHTML(typeof r === 'string' ? { name: r, color: m.color } : r)).join('');
  const boosting = m.boosting_since ? `<span class="mod-badge booster-badge"><i class="bi bi-rocket-takeoff-fill"></i> Booster</span>` : '';
  return `
    <div class="mod-member-head">
      <img src="${esc(secureUrl(m.avatar || '/logo-128.png'))}" alt="" class="mod-member-avatar">
      <div class="mod-member-info">
        <div class="mod-member-name-wrap">
          <strong class="mod-member-name">${esc(m.name || 'Unknown')}</strong>
          ${staffRoles}${boosting}
          <span class="mod-member-status">${modStatusDot(m.status || 'offline')} ${esc(modStatusLabel(m.status || 'offline'))}</span>
        </div>
        <span class="mod-member-username">@${esc(m.username || 'unknown')}</span>
        <span class="mod-member-id">ID: ${esc(m.id)}</span>
      </div>
    </div>
    <div class="mod-member-stats">
      <div class="mod-stat"><span class="mod-stat-label">Joined</span><span class="mod-stat-value">${esc(fmtDate(m.joined_at))}</span></div>
      <div class="mod-stat"><span class="mod-stat-label">On Discord Since</span><span class="mod-stat-value">${esc(fmtDate(m.created_at))}</span></div>
      <div class="mod-stat"><span class="mod-stat-label">Top Role</span><span class="mod-stat-value">${esc(m.top_role || '-')}</span></div>
      <div class="mod-stat"><span class="mod-stat-label">In Server</span><span class="mod-stat-value">${m.in_server ? 'Yes' : 'No'}</span></div>
    </div>
    <div class="mod-member-actions">
      ${m.can_moderate ? '' : '<span class="mod-muted">Cannot moderate this member (role hierarchy).</span>'}
      ${m.is_self ? '<span class="mod-muted">This is you.</span>' : ''}
    </div>`;
}

async function renderMod(container) {
  const user = Auth.user;
  if (!user) {
    renderLoginRequired(container, {
      title: 'Mod Panel',
      desc: 'Log in with Discord to open the moderator panel.',
    });
    return;
  }
  if (!user.can_mod) {
    renderMessagePanel(container, 'Moderators Only', 'This page is only for Area 69 moderators and staff.', '/dashboard', 'Back to My Dashboard');
    return;
  }

  container.innerHTML = `<div class="page-section mod-page">${loadingPanelHTML('Loading mod panel...')}</div>`;
  let overview;
  try {
    overview = await Auth.api('/api/mod/overview');
  } catch (err) {
    if (!container.isConnected) return;
    container.innerHTML = `<div class="page-section mod-page">${errorPanelHTML('Could not open the mod panel', err.message, 'mod-retry')}</div>`;
    const retry = container.querySelector('#mod-retry');
    if (retry) retry.addEventListener('click', () => renderMod(container));
    return;
  }
  if (!container.isConnected) return;

  const state = {
    tab: 'overview',
    overview,
    members: [],
    memberDetail: null,
    searchQuery: '',
    modMembers: [],
    modSearchQuery: '',
    modPage: 1,
    modTotalPages: 1,
    modTotal: 0,
    modReqSeq: 0,
    modLoading: false,
    pickerQuery: '',
    pickerResults: [],
    pickerLoading: false,
    pickerReqSeq: 0,
    banQuery: '',
    warnings: [],
    bans: [],
    afk: [],
    loading: false,
    error: null,
    selectedMemberId: null,
  };

  container.innerHTML = `
    <div class="page-section mod-page">
      <div class="mod-header">
        <div>
          <span class="section-eyebrow">Mod Panel</span>
          <h1>Moderation</h1>
          <p>Warn, timeout, kick, ban, clear messages and change nicknames. All actions are logged.</p>
        </div>
        <div class="mod-header-actions">
          <a href="/dashboard" class="btn btn-ghost btn-sm" data-link><i class="bi bi-arrow-left"></i> My Dashboard</a>
          <button type="button" class="btn btn-ghost btn-sm" id="mod-refresh-btn"><i class="bi bi-arrow-repeat"></i> Refresh</button>
        </div>
      </div>
      <div class="mod-status-strip" id="mod-status-strip"></div>
      <nav class="mod-tabs" role="tablist" aria-label="Moderator sections">
        ${MOD_TABS.map(t => {
    if (t.id === 'afk' && !overview.is_owner) return '';
    const perm = t.id === 'overview' ? null : (t.id === 'members' ? null : t.id === 'warnings' ? 'warn' : t.id === 'timeout' ? 'timeout' : t.id === 'ban' ? 'ban' : t.id === 'clear' ? 'clear' : t.id === 'nickname' ? 'nickname' : 'afk');
    const hasPerm = !perm || overview.permissions[perm];
    const ownerOnly = t.id === 'afk';
    return `<button type="button" class="mod-tab-btn${hasPerm ? '' : ' mod-tab-disabled'}" role="tab" id="mod-tab-${t.id}" data-mod-tab="${t.id}"${hasPerm ? '' : ' disabled'}${!hasPerm ? ` title="${ownerOnly ? 'Only the bot owner can use this section.' : `You need the ${modPermLabel(perm)} permission on Discord.`}"` : ''}><i class="bi ${t.icon}"></i> ${esc(t.label)}</button>`;
  }).join('')}
      </nav>
      <div class="mod-tab-body" id="mod-tab-body"></div>
    </div>`;
  const tabBody = container.querySelector('#mod-tab-body');

  function api(method, path, body) {
    return Auth.api(path, body === undefined ? { method } : { method, body });
  }

  function permEnabled(perm) {
    return !!((state.overview && state.overview.permissions) || {})[perm];
  }

  // ---- status strip -------------------------------------------------------

  function statusStripHTML() {
    const mod = (state.overview && state.overview.moderator) || {};
    const perms = (state.overview && state.overview.permissions) || {};
    const afkCount = state.overview.afk_count || 0;
    const botPerms = (state.overview && state.overview.bot_permissions) || {};
    const missingBotPerms = Object.entries(botPerms).filter(([_, ok]) => !ok);
    return `
      <div class="mod-chip" id="chip-mod">
        ${modStatusDot(mod.status || 'offline')}
        <span class="mod-chip-label">Moderator</span>
        <strong class="mod-chip-value">${esc(mod.name || 'Unknown')}</strong>
      </div>
      <div class="mod-chip${missingBotPerms.length ? ' is-warn' : ''}" id="chip-bot">
        <i class="bi ${missingBotPerms.length ? 'bi-exclamation-triangle' : 'bi-discord'}"></i>
        <span class="mod-chip-label">Bot</span>
        <strong class="mod-chip-value">${missingBotPerms.length ? 'Missing perms' : 'All good'}</strong>
      </div>
      ${state.overview && state.overview.is_owner ? `
      <div class="mod-chip" id="chip-afk">
        <i class="bi bi-moon"></i>
        <span class="mod-chip-label">AFK Users</span>
        <strong class="mod-chip-value">${afkCount}</strong>
      </div>` : ''}
      <div class="mod-chip" id="chip-perms">
        <i class="bi bi-shield-check"></i>
        <span class="mod-chip-label">Your Permissions</span>
        <strong class="mod-chip-value">${Object.entries(perms).filter(([_, v]) => v).length} active</strong>
      </div>`;
  }

  function updateStatusStrip() {
    const strip = container.querySelector('#mod-status-strip');
    if (strip) strip.innerHTML = statusStripHTML();
  }

  // ---- armConfirm helper --------------------------------------------------

  function armConfirm(slot, opts) {
    if (!slot) return;
    slot.dataset.armed = '1';
    slot.innerHTML = `<span class="mod-confirm">
      <span class="mod-confirm-q"><i class="bi bi-exclamation-triangle"></i> ${esc(opts.question)}</span>
      <button type="button" class="btn btn-danger btn-sm" data-confirm-yes>${esc(opts.confirmLabel || 'Yes')}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-confirm-no>Cancel</button>
    </span>`;
    const yes = slot.querySelector('[data-confirm-yes]');
    const no = slot.querySelector('[data-confirm-no]');
    no.addEventListener('click', () => {
      delete slot.dataset.armed;
      if (typeof opts.restore === 'function') opts.restore();
    });
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      no.disabled = true;
      yes.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Working...';
      const ok = await opts.run();
      if (ok === false) {
        delete slot.dataset.armed;
        if (typeof opts.restore === 'function') opts.restore();
      }
    });
  }

  // ---- tabs -----------------------------------------------------------------

  const tabButtons = [...container.querySelectorAll('[data-mod-tab]')];

  function paintTab() {
    if (!tabBody || !tabBody.isConnected) return;
    tabButtons.forEach(btn => {
      const active = btn.dataset.modTab === state.tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    });
    if (state.tab === 'overview') {
      tabBody.innerHTML = overviewTabHTML();
      bindOverviewEvents();
    } else if (state.tab === 'members') {
      paintMembers();
    } else if (state.tab === 'warnings') {
      paintWarnings();
    } else if (state.tab === 'timeout') {
      paintTimeout();
    } else if (state.tab === 'ban') {
      paintBan();
    } else if (state.tab === 'clear') {
      paintClear();
    } else if (state.tab === 'nickname') {
      paintNickname();
    } else if (state.tab === 'afk') {
      paintAFK();
    }
  }

  function switchTab(id) {
    const t = MOD_TABS.find(t => t.id === id);
    if (!t) return;
    const perm = id === 'overview' ? null : (id === 'members' ? null : id === 'warnings' ? 'warn' : id === 'timeout' ? 'timeout' : id === 'ban' ? 'ban' : id === 'clear' ? 'clear' : id === 'nickname' ? 'nickname' : 'afk');
    if (perm && !permEnabled(perm)) return;
    if (id === 'afk' && !(state.overview && state.overview.is_owner)) return;
    if (state.tab === id) return;
    state.tab = id;
    state.memberDetail = null;
    state.selectedMemberId = null;
    state.pickerQuery = '';
    state.pickerResults = [];
    state.pickerLoading = false;
    state.pickerReqSeq = (state.pickerReqSeq || 0) + 1;
    state.banQuery = '';
    paintTab();
  }

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.modTab));
    btn.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      let next = idx;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabButtons.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabButtons.length - 1;
      tabButtons[next].focus();
      switchTab(tabButtons[next].dataset.modTab);
    });
  });

  // ---- Overview tab ----------------------------------------------------------

  function overviewTabHTML() {
    const mod = (state.overview && state.overview.moderator) || {};
    const perms = (state.overview && state.overview.permissions) || {};
    const botPerms = (state.overview && state.overview.bot_permissions) || {};
    const modLog = (state.overview && state.overview.mod_log_channel) || null;
    const isOwner = !!(state.overview && state.overview.is_owner);
    const afkCount = (state.overview && state.overview.afk_count) || 0;
    const permLabels = ['warn', 'timeout', 'kick', 'ban', 'unban', 'clear', 'nickname'];
    const permItems = permLabels.map(p => {
      const on = !!perms[p];
      return `<label class="mod-perm-item ${on ? 'mod-perm-on' : 'mod-perm-off'}"><input type="checkbox" disabled${on ? ' checked' : ''}><span>${esc(modPermLabel(p))}</span></label>`;
    }).join('');
    const botEntries = Object.entries(botPerms || {});
    const missing = botEntries.filter(([, ok]) => !ok).map(([p]) => p);
    const missingText = 'The bot is missing: ' + missing.map(p => esc(modPermLabel(p))).join(', ') + '. Ask an owner to adjust the bot\'s role.';
    return `
      <div class="mod-overview-grid">
        <section class="card mod-card">
          <h3><i class="bi bi-person-badge"></i> Moderator</h3>
          <div class="mod-mod-info">
            <img src="${esc(secureUrl(mod.avatar || '/logo-128.png'))}" alt="" class="mod-mod-avatar">
            <div class="mod-mod-meta">
              <strong>${esc(mod.name || 'Unknown')}</strong>
              <span class="mod-mod-username">@${esc(mod.username || 'unknown')}</span>
              <span class="mod-mod-id">ID: ${esc(mod.id)}</span>
              <span class="mod-mod-role">Top role: ${esc(mod.top_role || '-')}</span>
            </div>
          </div>
        </section>
        <section class="card mod-card mod-permissions-card">
          <h3><i class="bi bi-shield-check"></i> Your Discord Permissions</h3>
          <div class="mod-perm-grid">${permItems}</div>
        </section>
        <section class="card mod-card">
          <h3><i class="bi bi-moon"></i> ${isOwner ? 'AFK &amp; Bot' : 'Bot &amp; Log'}</h3>
          <div class="mod-overview-stats">
            ${isOwner ? `<div class="mod-stat-big">
              <span class="mod-stat-big-value">${afkCount}</span>
              <span class="mod-stat-big-label">AFK Users</span>
            </div>` : ''}
            <div class="mod-stat-big">
              <span class="mod-stat-big-value">${missing.length}</span>
              <span class="mod-stat-big-label">Missing Bot Permissions</span>
            </div>
            <div class="mod-stat-big">
              <span class="mod-stat-big-value">${modLog ? esc(modLog.name) : 'Not set'}</span>
              <span class="mod-stat-big-label">Mod Log Channel</span>
            </div>
          </div>
          ${modLog ? `<p class="mod-muted">Actions are posted to #${esc(modLog.name)}.</p>` : '<p class="mod-muted">No moderation log channel configured. Ask an owner to set one in the Owner Panel.</p>'}
        </section>
        <section class="card mod-card mod-bot-perms-card">
          <h3><i class="bi bi-robot"></i> Bot Permissions</h3>
          <div class="mod-perm-grid">${botEntries.map(([p, ok]) => `<label class="mod-perm-item ${ok ? 'mod-perm-on' : 'mod-perm-off'}"><input type="checkbox" disabled${ok ? ' checked' : ''}><span>${esc(modPermLabel(p))}</span></label>`).join('')}</div>
          ${missing.length ? `<p class="mod-muted warn">${missingText}</p>` : ''}
        </section>
      </div>`;
  }

  function missingBotPerms(botPerms) {
    return Object.entries(botPerms || {}).filter(([_, ok]) => !ok);
  }

  function bindOverviewEvents() {
    // nothing interactive yet
  }

  // ---- Shared member browser (used by Members + all action tabs) ------------

  async function loadModMembers(page) {
    const seq = (state.modReqSeq = (state.modReqSeq || 0) + 1);
    state.modLoading = true;
    try {
      const q = state.modSearchQuery || '';
      const p = Math.max(1, Number(page) || 1);
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      params.set('page', String(p));
      const data = await api('GET', `/api/mod/members?${params.toString()}`);
      if (seq !== state.modReqSeq) return;
      state.modMembers = Array.isArray(data.members) ? data.members : [];
      state.modPage = Number(data.page) || p;
      state.modTotalPages = Number(data.total_pages) || 1;
      state.modTotal = Number(data.total) || state.modMembers.length;
    } catch (err) {
      if (seq !== state.modReqSeq) return;
      state.modMembers = [];
      state.modPage = 1;
      state.modTotalPages = 1;
      state.modTotal = 0;
    } finally {
      if (seq === state.modReqSeq) state.modLoading = false;
    }
  }

  function modMemberCardHTML(m) {
    const selected = !!(state.memberDetail && state.memberDetail.member.id === m.id);
    const isStaff = !!(m.staff_roles && m.staff_roles.length);
    const role = isStaff ? { name: m.staff_roles[0], color: m.color } : null;
    return `
      <button type="button" class="card member-tile mod-member-tile${selected ? ' mod-member-selected' : ''}" data-mod-member="${esc(m.id)}" title="Select ${esc(m.name)} for moderation">
        <div class="member-tile-avatar-wrap">
          <img src="${esc(secureUrl(m.avatar || '/logo-128.png'))}" alt="${esc(m.name)}" class="member-tile-avatar" loading="lazy">
          ${m.avatar_decoration ? `<img src="${esc(secureUrl(m.avatar_decoration))}" class="member-tile-decoration" alt="" loading="lazy">` : ''}
          <span class="staff-status-svg" title="${esc(m.status || 'offline')}">${statusSVG(m.status)}</span>
        </div>
        <h4>${esc(m.name)}</h4>
        <span class="member-tile-username">@${esc(m.username || 'unknown')}</span>
        <div class="member-tile-badges">
          ${isStaff ? roleBadgeHTML(role) : '<span class="role-badge role-muted">Member</span>'}
        </div>
      </button>`;
  }

  function modMemberResultsHTML() {
    if (state.modLoading && !state.modMembers.length) return loadingPanelHTML('Searching members...');
    if (!state.modMembers.length) {
      const q = state.modSearchQuery || '';
      return `<div class="card mod-empty" style="grid-column:1/-1;"><i class="bi bi-search"></i><p>No members found${q ? ` matching "${esc(q)}"` : ''}.</p></div>`;
    }
    return state.modMembers.map(modMemberCardHTML).join('');
  }

  function modMemberPaginationHTML() {
    if (state.modTotalPages <= 1) return '';
    return `
      <button type="button" data-mod-page="${state.modPage - 1}" ${state.modPage <= 1 ? 'disabled' : ''}><i class="bi bi-chevron-left"></i> Previous</button>
      <span class="pagination-info">Page ${state.modPage} of ${state.modTotalPages}</span>
      <button type="button" data-mod-page="${state.modPage + 1}" ${state.modPage >= state.modTotalPages ? 'disabled' : ''}>Next <i class="bi bi-chevron-right"></i></button>`;
  }

  function modMemberCountText() {
    const q = state.modSearchQuery || '';
    return `${state.modTotal} member${state.modTotal === 1 ? '' : 's'}${q ? ` matching "${q}"` : ''}`;
  }

  function renderModMemberSelector() {
    const query = state.modSearchQuery || '';
    return `
      <div class="mod-member-selector">
        <div class="members-toolbar">
          <div class="search-box">
            <i class="bi bi-search"></i>
            <input type="search" id="mod-member-search-global" placeholder="Search members by name, username or ID..." value="${esc(query)}" autocomplete="off" maxlength="100" aria-label="Search members">
          </div>
          <span class="members-count" id="mod-member-count">${esc(modMemberCountText())}</span>
        </div>
        <div class="members-grid" id="mod-member-grid">${modMemberResultsHTML()}</div>
        <div class="pagination" id="mod-member-pagination">${modMemberPaginationHTML()}</div>
      </div>`;
  }

  // Updates only the result grid/count/pagination so the search input keeps focus.
  function refreshModMemberResults() {
    const grid = tabBody.querySelector('#mod-member-grid');
    const pag = tabBody.querySelector('#mod-member-pagination');
    const count = tabBody.querySelector('#mod-member-count');
    if (grid) grid.innerHTML = modMemberResultsHTML();
    if (pag) pag.innerHTML = modMemberPaginationHTML();
    if (count) count.textContent = modMemberCountText();
    bindModMemberPagination(tabBody);
  }

  function bindModMemberPagination(containerEl) {
    const pag = containerEl.querySelector('#mod-member-pagination');
    if (!pag) return;
    pag.querySelectorAll('[data-mod-page]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const page = Number(btn.dataset.modPage) || 1;
        await loadModMembers(page);
        if (state.tab !== 'overview' && container.isConnected) refreshModMemberResults();
      });
    });
  }

  function bindModMemberSelector(containerEl) {
    const searchInput = containerEl.querySelector('#mod-member-search-global');
    if (searchInput) {
      let debounceTimer = null;
      searchInput.addEventListener('input', () => {
        state.modSearchQuery = searchInput.value.trim();
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(async () => {
          await loadModMembers(1);
          if (state.tab !== 'overview' && container.isConnected) refreshModMemberResults();
        }, 250);
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') e.preventDefault();
      });
    }
    bindModMemberPagination(containerEl);
    const grid = containerEl.querySelector('#mod-member-grid');
    if (grid) {
      grid.addEventListener('click', async (e) => {
        const item = e.target.closest('.mod-member-tile');
        if (!item) return;
        const uid = item.dataset.modMember;
        if (state.memberDetail && state.memberDetail.member.id === uid) {
          state.memberDetail = null;
          state.selectedMemberId = null;
        } else {
          state.selectedMemberId = uid;
          try {
            const data = await api('GET', `/api/mod/members/${encodeURIComponent(uid)}`);
            state.memberDetail = data;
          } catch (err) {
            showNotification(err.message || 'Could not load member details.', 'error');
            return;
          }
        }
        if (state.tab === 'members') paintMembers();
        else paintTab();
      });
    }
  }

  // ---- Compact member picker (used by action tabs) --------------------------

  function pickerResultsHTML() {
    const q = state.pickerQuery || '';
    if (!q) return '<p class="mod-picker-hint"><i class="bi bi-info-circle"></i> Start typing to find a member.</p>';
    if (state.pickerLoading) return '<p class="mod-picker-hint"><i class="bi bi-arrow-repeat spin"></i> Searching...</p>';
    if (!state.pickerResults.length) return `<p class="mod-picker-hint"><i class="bi bi-search"></i> No members found matching "${esc(q)}".</p>`;
    return state.pickerResults.map(m => {
      const isStaff = !!(m.staff_roles && m.staff_roles.length);
      const role = isStaff ? { name: m.staff_roles[0], color: m.color } : null;
      return `
        <button type="button" class="mod-picker-item" data-pick-uid="${esc(m.id)}">
          <img src="${esc(secureUrl(m.avatar || '/logo-128.png'))}" alt="" class="mod-picker-item-avatar" loading="lazy">
          <span class="mod-picker-item-who">
            <strong>${esc(m.name)}</strong>
            <span>@${esc(m.username || 'unknown')}</span>
          </span>
          ${isStaff ? roleBadgeHTML(role) : '<span class="role-badge role-muted">Member</span>'}
        </button>`;
    }).join('');
  }

  function renderModMemberPicker(opts = {}) {
    const optional = !!opts.optional;
    const label = opts.label || (optional ? 'Filter by member (optional)' : 'Select a member');
    const changeLabel = optional ? 'Clear Filter' : 'Change Member';
    const detail = state.memberDetail;
    if (detail && detail.member) {
      const m = detail.member;
      const isStaff = !!(m.staff_roles && m.staff_roles.length);
      const role = isStaff ? { name: m.staff_roles[0], color: m.color } : null;
      return `
        <div class="mod-picker mod-picker-has-target">
          <div class="mod-picker-selected">
            <img src="${esc(secureUrl(m.avatar || '/logo-128.png'))}" alt="" class="mod-picker-avatar">
            <div class="mod-picker-who">
              <strong>${esc(m.name)}</strong>
              <span>@${esc(m.username || 'unknown')} · ${esc(m.id)}</span>
            </div>
            <div class="mod-picker-badges">
              ${isStaff ? roleBadgeHTML(role) : '<span class="role-badge role-muted">Member</span>'}
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="mod-picker-change"><i class="bi bi-arrow-repeat"></i> ${esc(changeLabel)}</button>
          </div>
        </div>`;
    }
    return `
      <div class="mod-picker">
        <label class="mod-picker-label" for="mod-picker-search"><i class="bi bi-person"></i> ${esc(label)}</label>
        <div class="search-box mod-picker-search">
          <i class="bi bi-search"></i>
          <input type="search" id="mod-picker-search" placeholder="Search by name, username or ID..." value="${esc(state.pickerQuery || '')}" autocomplete="off" maxlength="100" aria-label="${esc(label)}">
        </div>
        <div class="mod-picker-results" id="mod-picker-results">${pickerResultsHTML()}</div>
      </div>`;
  }

  function refreshPickerResults() {
    const box = tabBody.querySelector('#mod-picker-results');
    if (box) box.innerHTML = pickerResultsHTML();
  }

  async function runPickerSearch(q) {
    const seq = (state.pickerReqSeq = (state.pickerReqSeq || 0) + 1);
    state.pickerLoading = true;
    refreshPickerResults();
    try {
      const data = await api('GET', `/api/mod/members?q=${encodeURIComponent(q)}&page=1`);
      if (seq !== state.pickerReqSeq) return;
      state.pickerResults = Array.isArray(data.members) ? data.members.slice(0, 12) : [];
    } catch (err) {
      if (seq !== state.pickerReqSeq) return;
      state.pickerResults = [];
    } finally {
      if (seq === state.pickerReqSeq) {
        state.pickerLoading = false;
        refreshPickerResults();
      }
    }
  }

  async function pickPickerMember(uid) {
    if (!uid) return;
    try {
      const data = await api('GET', `/api/mod/members/${encodeURIComponent(uid)}`);
      state.memberDetail = data;
      state.selectedMemberId = uid;
      state.pickerQuery = '';
      state.pickerResults = [];
      state.pickerLoading = false;
      state.pickerReqSeq = (state.pickerReqSeq || 0) + 1;
    } catch (err) {
      showNotification(err.message || 'Could not load member details.', 'error');
      return;
    }
    if (state.tab !== 'overview' && tabBody.isConnected) paintTab();
  }

  function bindModMemberPicker(containerEl) {
    const changeBtn = containerEl.querySelector('#mod-picker-change');
    if (changeBtn) {
      changeBtn.addEventListener('click', () => {
        state.memberDetail = null;
        state.selectedMemberId = null;
        state.pickerQuery = '';
        state.pickerResults = [];
        state.pickerLoading = false;
        state.pickerReqSeq = (state.pickerReqSeq || 0) + 1;
        paintTab();
      });
    }
    const input = containerEl.querySelector('#mod-picker-search');
    const results = containerEl.querySelector('#mod-picker-results');
    if (!input || !results) return;
    let debounceTimer = null;
    input.addEventListener('input', () => {
      state.pickerQuery = input.value.trim();
      if (debounceTimer) clearTimeout(debounceTimer);
      state.pickerResults = [];
      if (!state.pickerQuery) {
        state.pickerReqSeq = (state.pickerReqSeq || 0) + 1;
        state.pickerLoading = false;
        refreshPickerResults();
        return;
      }
      state.pickerLoading = true;
      state.pickerReqSeq = (state.pickerReqSeq || 0) + 1;
      refreshPickerResults();
      debounceTimer = setTimeout(() => runPickerSearch(state.pickerQuery), 200);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (state.pickerResults.length && !state.pickerLoading) pickPickerMember(state.pickerResults[0].id);
      } else if (e.key === 'Escape') {
        input.value = '';
        state.pickerQuery = '';
        state.pickerResults = [];
        state.pickerLoading = false;
        state.pickerReqSeq = (state.pickerReqSeq || 0) + 1;
        refreshPickerResults();
      }
    });
    results.addEventListener('click', (e) => {
      const item = e.target.closest('[data-pick-uid]');
      if (item) pickPickerMember(item.dataset.pickUid);
    });
  }

  // ---- Members tab -----------------------------------------------------------

  async function loadMemberDetail(uid) {
    try {
      const data = await api('GET', `/api/mod/members/${encodeURIComponent(uid)}`);
      state.memberDetail = data;
    } catch (err) {
      showNotification(err.message || 'Could not load member details.', 'error');
    }
  }

  function memberDetailHTML() {
    const d = state.memberDetail;
    if (!d) return '';
    const m = d.member;
    const canWarn = d.permissions.warn && d.can_moderate && !d.is_self;
    const canTimeout = d.permissions.timeout && d.can_moderate && !d.is_self && !d.timeout.timed_out;
    const canRemoveTimeout = d.permissions.timeout && d.can_moderate && !d.is_self && d.timeout.timed_out;
    const canKick = d.permissions.kick && d.can_moderate && !d.is_self;
    const canBan = d.permissions.ban && d.can_moderate && !d.is_self;
    const canNick = d.permissions.nickname && d.can_moderate && !d.is_self;
    const canRemoveWarn = !!(d.permissions.warn && d.can_moderate && !d.is_self);
    const tz = d.timezone || null;
    return `
      <div class="mod-member-detail card mod-card">
        ${modMemberSummaryHTML(m, d.permissions)}
        <div class="mod-member-detail-grid">
          <section class="mod-detail-section">
            <h4><i class="bi bi-exclamation-triangle"></i> Warnings (${d.warning_count}/${d.max_warnings})</h4>
            ${d.warnings.length ? d.warnings.map(w => modWarningHTML(w, canRemoveWarn)).join('') : '<p class="mod-muted">No warnings.</p>'}
            ${d.warnings_until_ban === 0 ? '<span class="mod-muted warn">At max warnings - next warning triggers auto-ban.</span>' : `<span class="mod-muted">${d.warnings_until_ban} warning(s) until auto-ban.</span>`}
          </section>
          <section class="mod-detail-section">
            <h4><i class="bi bi-clock"></i> Timeout</h4>
            ${d.timeout.timed_out ? `<p>Timed out until <strong>${esc(fmtDateTime(d.timeout.until))}</strong>.</p>` : '<p class="mod-muted">Not timed out.</p>'}
          </section>
          ${d.afk ? `
          <section class="mod-detail-section">
            <h4><i class="bi bi-moon"></i> AFK</h4>
            <p>${esc(d.afk.reason || 'AFK')}</p>
            ${d.afk.original_nick ? `<p class="mod-muted">Original nickname: ${esc(d.afk.original_nick)}</p>` : ''}
          </section>` : ''}
          <section class="mod-detail-section">
            <h4><i class="bi bi-clock"></i> Timezone</h4>
            ${tz ? `<p>${esc(tz)}</p>` : '<p class="mod-muted">Not set.</p>'}
          </section>
        </div>
        <div class="mod-member-action-buttons">
          ${canWarn ? `<button type="button" class="btn btn-danger btn-sm mod-action-warn" data-mod-action-warn="${esc(m.id)}"><i class="bi bi-exclamation-triangle"></i> Warn</button>` : ''}
          ${canTimeout ? `<button type="button" class="btn btn-warning btn-sm mod-action-timeout" data-mod-action-timeout="${esc(m.id)}"><i class="bi bi-clock"></i> Timeout</button>` : ''}
          ${canRemoveTimeout ? `<button type="button" class="btn btn-ghost btn-sm mod-action-remove-timeout" data-mod-action-remove-timeout="${esc(m.id)}"><i class="bi bi-clock-fill"></i> Remove Timeout</button>` : ''}
          ${canKick ? `<button type="button" class="btn btn-danger btn-sm mod-action-kick" data-mod-action-kick="${esc(m.id)}"><i class="bi bi-door-open"></i> Kick</button>` : ''}
          ${canBan ? `<button type="button" class="btn btn-danger btn-sm mod-action-ban" data-mod-action-ban="${esc(m.id)}"><i class="bi bi-person-slash"></i> Ban</button>` : ''}
          ${canNick ? `<button type="button" class="btn btn-ghost btn-sm mod-action-nick" data-mod-action-nick="${esc(m.id)}"><i class="bi bi-pencil"></i> Nickname</button>` : ''}
        </div>
        <div class="mod-action-slot" id="mod-member-action-slot"></div>
      </div>`;
  }

  async function paintMembers() {
    if (state.tab !== 'members' || !tabBody.isConnected) return;
    if (!state.modMembers.length && !state.modSearchQuery && !state.modLoading) await loadModMembers(state.modPage || 1);
    if (state.tab !== 'members' || !tabBody.isConnected) return;
    tabBody.innerHTML = `
      ${renderModMemberSelector()}
      ${state.memberDetail ? `
      <div class="mod-members-header">
        <span class="mod-muted">Showing details for <strong>${esc(state.memberDetail.member.name)}</strong></span>
        <button type="button" class="btn btn-ghost btn-sm" id="mod-member-detail-close"><i class="bi bi-x-lg"></i> Close Details</button>
      </div>
      ${memberDetailHTML()}` : ''}`;
    bindModMemberSelector(tabBody);
    bindMemberListEvents();
  }

  function bindMemberListEvents() {
    const close = tabBody.querySelector('#mod-member-detail-close');
    if (close) close.addEventListener('click', () => { state.memberDetail = null; state.selectedMemberId = null; paintMembers(); });

    // Action buttons
    tabBody.querySelectorAll('[data-mod-action-warn]').forEach(btn => {
      btn.addEventListener('click', () => openWarnForm(btn.dataset.modWarn || btn.dataset.modActionWarn));
    });
    tabBody.querySelectorAll('[data-mod-action-timeout]').forEach(btn => {
      btn.addEventListener('click', () => openTimeoutForm(btn.dataset.modActionTimeout));
    });
    tabBody.querySelectorAll('[data-mod-action-remove-timeout]').forEach(btn => {
      btn.addEventListener('click', () => doRemoveTimeout(btn.dataset.modActionRemoveTimeout));
    });
    tabBody.querySelectorAll('[data-mod-action-kick]').forEach(btn => {
      btn.addEventListener('click', () => doKick(btn.dataset.modActionKick));
    });
    tabBody.querySelectorAll('[data-mod-action-ban]').forEach(btn => {
      btn.addEventListener('click', () => doBan(btn.dataset.modActionBan));
    });
    tabBody.querySelectorAll('[data-mod-action-nick]').forEach(btn => {
      btn.addEventListener('click', () => openNicknameForm(btn.dataset.modActionNick));
    });

    // Remove a warning straight from the member detail card
    tabBody.querySelectorAll('.mod-action-warn-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = state.memberDetail ? state.memberDetail.member.id : state.selectedMemberId;
        if (!uid) return;
        armConfirm(btn.closest('.mod-warning-item')?.querySelector('.mod-action-slot') || tabBody, {
          question: 'Remove this warning?',
          confirmLabel: 'Yes, remove',
          run: async () => {
            try {
              await api('POST', '/api/mod/warnings/remove', { user_id: uid, reason: 'Removed via website mod panel' });
              showNotification('Warning removed.', 'success');
              await loadMemberDetail(uid);
              paintMembers();
              return true;
            } catch (err) { showNotification(err.message || 'Could not remove warning.', 'error'); return false; }
          },
          restore: () => paintMembers(),
        });
      });
    });
  }

  function openWarnForm(uid) {
    state.selectedMemberId = uid;
    state.tab = 'warnings';
    paintTab();
  }

  function openTimeoutForm(uid) {
    state.selectedMemberId = uid;
    state.tab = 'timeout';
    paintTab();
  }

  async function doRemoveTimeout(uid) {
    const slot = tabBody.querySelector('#mod-member-action-slot');
    armConfirm(slot, {
      question: `Remove timeout for this member?`,
      confirmLabel: 'Yes, remove',
      run: async () => {
        try {
          await api('POST', '/api/mod/timeout/remove', { user_id: uid, reason: 'Removed via website mod panel' });
          showNotification('Timeout removed.', 'success');
          state.memberDetail = null;
          paintMembers();
          return true;
        } catch (err) { showNotification(err.message || 'Could not remove timeout.', 'error'); return false; }
      },
      restore: () => paintMembers(),
    });
  }

  async function doKick(uid) {
    const slot = tabBody.querySelector('#mod-member-action-slot');
    armConfirm(slot, {
      question: `Kick this member from the server?`,
      confirmLabel: 'Yes, kick',
      run: async () => {
        try {
          await api('POST', '/api/mod/kick', { user_id: uid, reason: 'Kicked via website mod panel' });
          showNotification('Member kicked.', 'success');
          state.memberDetail = null;
          paintMembers();
          return true;
        } catch (err) { showNotification(err.message || 'Could not kick member.', 'error'); return false; }
      },
      restore: () => paintMembers(),
    });
  }

  async function doBan(uid) {
    const slot = tabBody.querySelector('#mod-member-action-slot');
    armConfirm(slot, {
      question: `Ban this member from the server?`,
      confirmLabel: 'Yes, ban',
      run: async () => {
        try {
          await api('POST', '/api/mod/ban', { user_id: uid, reason: 'Banned via website mod panel' });
          showNotification('Member banned.', 'success');
          state.memberDetail = null;
          paintMembers();
          return true;
        } catch (err) { showNotification(err.message || 'Could not ban member.', 'error'); return false; }
      },
      restore: () => paintMembers(),
    });
  }

  function openNicknameForm(uid) {
    state.selectedMemberId = uid;
    state.tab = 'nickname';
    paintTab();
  }

  // ---- Warnings tab ----------------------------------------------------------

  function paintWarnings() {
    if (state.tab !== 'warnings' || !tabBody.isConnected) return;
    tabBody.innerHTML = warningsTabHTML();
    bindWarningsEvents();
  }

  function warningsTabHTML() {
    const detail = state.memberDetail;
    const target = detail ? detail.member : null;
    const canWarn = detail ? (detail.permissions.warn && detail.can_moderate && !detail.is_self) : false;
    return `
      <div class="mod-action-header">
        <h3><i class="bi bi-exclamation-triangle"></i> Warn Member</h3>
        <p class="mod-muted">Search for a member, enter a reason, then warn them.</p>
      </div>
      ${renderModMemberPicker()}
      <form id="mod-warn-form" class="card mod-card mod-warn-form" novalidate>
        <div class="field wide">
          <label for="mod-warn-reason"><i class="bi bi-chat-left-text"></i> Reason</label>
          <textarea id="mod-warn-reason" rows="3" placeholder="Why are you warning this member?" maxlength="500"></textarea>
        </div>
        <div class="form-actions mod-warn-actions">
          <button type="submit" class="btn btn-danger btn-sm"${!canWarn ? ' disabled' : ''}><i class="bi bi-exclamation-triangle"></i> Warn Member</button>
        </div>
      </form>
      ${target ? `
      <section class="card mod-card mod-warning-list-card">
        <h3><i class="bi bi-list-ul"></i> Warnings for ${esc(target.name)}</h3>
        ${detail.warnings.length ? detail.warnings.map(w => modWarningHTML(w, canWarn)).join('') : '<p class="mod-muted">No warnings on record.</p>'}
      </section>` : ''}`;
  }

  function bindWarningsEvents() {
    bindModMemberPicker(tabBody);
    const form = tabBody.querySelector('#mod-warn-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const uid = state.memberDetail ? state.memberDetail.member.id : null;
      if (!uid) { showNotification('Select a member first.', 'error'); return; }
      const reasonEl = tabBody.querySelector('#mod-warn-reason');
      const reason = reasonEl ? reasonEl.value : '';
      const btn = form.querySelector('button[type="submit"]');
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Warning...';
      try {
        const data = await api('POST', '/api/mod/warn', { user_id: uid, reason });
        showNotification(data.message || 'Member warned.', 'success');
        state.memberDetail = null;
        state.selectedMemberId = null;
        paintWarnings();
      } catch (err) { showNotification(err.message || 'Could not warn member.', 'error'); }
      finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
    });

    const removeBtns = tabBody.querySelectorAll('.mod-action-warn-remove');
    removeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = state.memberDetail ? state.memberDetail.member.id : state.selectedMemberId;
        if (!uid) return;
        armConfirm(btn.closest('.mod-warning-item')?.querySelector('.mod-action-slot') || tabBody, {
          question: 'Remove this warning?',
          confirmLabel: 'Yes, remove',
          run: async () => {
            try {
              await api('POST', '/api/mod/warnings/remove', { user_id: uid, reason: 'Removed via website mod panel' });
              showNotification('Warning removed.', 'success');
              await loadMemberDetail(uid);
              paintWarnings();
              return true;
            } catch (err) { showNotification(err.message || 'Could not remove warning.', 'error'); return false; }
          },
          restore: () => paintWarnings(),
        });
      });
    });
  }

  // ---- Timeout tab -----------------------------------------------------------

  function paintTimeout() {
    if (state.tab !== 'timeout' || !tabBody.isConnected) return;
    tabBody.innerHTML = timeoutTabHTML();
    bindTimeoutEvents();
  }

  function timeoutTabHTML() {
    const detail = state.memberDetail;
    const canTimeout = detail ? (detail.permissions.timeout && detail.can_moderate && !detail.is_self && !detail.timeout.timed_out) : false;
    return `
      <div class="mod-action-header">
        <h3><i class="bi bi-clock"></i> Timeout Member</h3>
        <p class="mod-muted">Search for a member, choose a duration and reason, then time them out.</p>
      </div>
      ${renderModMemberPicker()}
      <form id="mod-timeout-form" class="card mod-card mod-timeout-form" novalidate>
        <div class="field">
          <label for="mod-timeout-duration"><i class="bi bi-clock"></i> Duration</label>
          <input id="mod-timeout-duration" type="text" placeholder="e.g. 10m, 1h, 1d" maxlength="32">
          <span class="field-hint">Seconds, minutes, hours, days or weeks (max 28 days).</span>
        </div>
        <div class="field wide">
          <label for="mod-timeout-reason"><i class="bi bi-chat-left-text"></i> Reason</label>
          <textarea id="mod-timeout-reason" rows="3" placeholder="Why are you timing out this member?" maxlength="500"></textarea>
        </div>
        <div class="form-actions mod-timeout-actions">
          <button type="submit" class="btn btn-danger btn-sm"${!canTimeout ? ' disabled' : ''}><i class="bi bi-clock"></i> Timeout Member</button>
        </div>
      </form>
      ${detail && detail.timeout.timed_out ? `
      <section class="card mod-card mod-timeout-remove-card">
        <h3><i class="bi bi-clock-fill"></i> Remove Timeout</h3>
        <p>${esc(detail.member.name)} is timed out until <strong>${esc(fmtDateTime(detail.timeout.until))}</strong>.</p>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="mod-timeout-remove-btn"><i class="bi bi-clock-fill"></i> Remove Timeout</button>
        </div>
      </section>` : ''}`;
  }

  function bindTimeoutEvents() {
    bindModMemberPicker(tabBody);
    const form = tabBody.querySelector('#mod-timeout-form');
    if (!form) return;
    const removeBtn = tabBody.querySelector('#mod-timeout-remove-btn');
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        const uid = state.memberDetail ? state.memberDetail.member.id : null;
        if (!uid) return;
        armConfirm(removeBtn.parentElement, {
          question: `Remove timeout for this member?`,
          confirmLabel: 'Yes, remove',
          run: async () => {
            try {
              await api('POST', '/api/mod/timeout/remove', { user_id: uid, reason: 'Removed via website mod panel' });
              showNotification('Timeout removed.', 'success');
              await loadMemberDetail(uid);
              paintTimeout();
              return true;
            } catch (err) { showNotification(err.message || 'Could not remove timeout.', 'error'); return false; }
          },
          restore: () => paintTimeout(),
        });
      });
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const uid = state.memberDetail ? state.memberDetail.member.id : null;
      if (!uid) { showNotification('Select a member first.', 'error'); return; }
      const durationEl = tabBody.querySelector('#mod-timeout-duration');
      const reasonEl = tabBody.querySelector('#mod-timeout-reason');
      const duration = durationEl ? durationEl.value : '';
      const reason = reasonEl ? reasonEl.value : '';
      if (!duration) { showNotification('Enter a duration.', 'error'); return; }
      const btn = form.querySelector('button[type="submit"]');
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Timing out...';
      try {
        const data = await api('POST', '/api/mod/timeout', { user_id: uid, duration, reason });
        showNotification(data.message || 'Member timed out.', 'success');
        state.memberDetail = null;
        state.selectedMemberId = null;
        paintTimeout();
      } catch (err) { showNotification(err.message || 'Could not timeout member.', 'error'); }
      finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
    });
  }

  // ---- Ban tab ---------------------------------------------------------------

  async function loadBans() {
    state.error = null;
    try {
      const data = await api('GET', '/api/mod/bans');
      state.bans = Array.isArray(data.bans) ? data.bans : [];
    } catch (err) {
      state.error = err.message || 'Could not load bans.';
    }
  }

  async function paintBan() {
    if (state.tab !== 'ban' || !tabBody.isConnected) return;
    if (!state.bans.length && !state.error) await loadBans();
    if (state.tab !== 'ban' || !tabBody.isConnected) return;
    tabBody.innerHTML = banTabHTML();
    bindBanEvents();
  }

  function filteredBans() {
    const q = (state.banQuery || '').trim().toLowerCase().replace(/^@/, '');
    if (!q) return state.bans || [];
    return (state.bans || []).filter(b => {
      const name = String(b.name || '').toLowerCase();
      const username = String(b.username || '').toLowerCase();
      const id = String(b.id || '').toLowerCase();
      return name.includes(q) || username.includes(q) || id.includes(q);
    });
  }

  function banListItemsHTML() {
    const items = filteredBans();
    const q = (state.banQuery || '').trim();
    if (!items.length) {
      return `<p class="mod-muted">${q ? `No banned users matching "${esc(q)}".` : 'No banned users.'}</p>`;
    }
    return items.map(b => `
        <div class="mod-ban-item">
          <img src="${esc(secureUrl(b.avatar || '/logo-128.png'))}" alt="" class="mod-ban-avatar">
          <div class="mod-ban-info">
            <strong>${esc(b.name || 'Unknown')}</strong>
            <span class="mod-ban-id">${esc(b.username ? '@' + b.username + ' · ' : '')}${esc(b.id)}</span>
            ${b.reason ? `<span class="mod-ban-reason">${esc(b.reason)}</span>` : ''}
          </div>
          <button type="button" class="btn btn-ghost btn-sm mod-ban-unban" data-mod-ban-unban="${esc(b.id)}"><i class="bi bi-person-check-fill"></i> Unban</button>
        </div>`).join('');
  }

  function refreshBanResults() {
    const list = tabBody.querySelector('#mod-ban-list');
    const count = tabBody.querySelector('#mod-ban-count');
    if (list) list.innerHTML = banListItemsHTML();
    const total = (state.bans || []).length;
    const shown = filteredBans().length;
    const q = (state.banQuery || '').trim();
    if (count) count.textContent = q ? `(${shown} of ${total})` : `(${total})`;
  }

  function banTabHTML() {
    const detail = state.memberDetail;
    const canBan = detail ? (detail.permissions.ban && detail.can_moderate && !detail.is_self) : false;
    const totalBans = (state.bans || []).length;
    return `
      <div class="mod-action-header">
        <h3><i class="bi bi-person-slash"></i> Ban Member</h3>
        <p class="mod-muted">Search for a member, enter a reason, then ban them.</p>
      </div>
      ${renderModMemberPicker({ label: 'Select a member to ban' })}
      <form id="mod-ban-form" class="card mod-card mod-ban-form" novalidate>
        <div class="field wide">
          <label for="mod-ban-reason"><i class="bi bi-chat-left-text"></i> Reason</label>
          <textarea id="mod-ban-reason" rows="3" placeholder="Why are you banning this member?" maxlength="500"></textarea>
        </div>
        <div class="form-actions mod-ban-actions">
          <button type="submit" class="btn btn-danger btn-sm"${!canBan ? ' disabled' : ''}><i class="bi bi-person-slash"></i> Ban Member</button>
        </div>
      </form>

      <section class="card mod-card mod-ban-list-card">
        <h3><i class="bi bi-list-ul"></i> Ban List <span id="mod-ban-count">(${totalBans})</span></h3>
        <div class="search-box mod-ban-search">
          <i class="bi bi-search"></i>
          <input type="search" id="mod-ban-search" placeholder="Search banned users by name, username or ID..." value="${esc(state.banQuery || '')}" autocomplete="off" maxlength="100" aria-label="Search banned users">
        </div>
        <div class="mod-ban-list" id="mod-ban-list">${banListItemsHTML()}</div>
      </section>`;
  }

  function bindBanEvents() {
    bindModMemberPicker(tabBody);
    const searchInput = tabBody.querySelector('#mod-ban-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.banQuery = searchInput.value;
        refreshBanResults();
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') e.preventDefault();
      });
    }
    const form = tabBody.querySelector('#mod-ban-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const detail = state.memberDetail;
        if (!detail) { showNotification('Select a member first.', 'error'); return; }
        const uid = detail.member.id;
        const reasonEl = tabBody.querySelector('#mod-ban-reason');
        const reason = reasonEl ? reasonEl.value || '' : '';
        const btn = form.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Banning...';
        try {
          const data = await api('POST', '/api/mod/ban', { user_id: uid, reason });
          showNotification(data.message || 'Member banned.', 'success');
          state.memberDetail = null;
          state.selectedMemberId = null;
          await loadBans();
          paintBan();
        } catch (err) { showNotification(err.message || 'Could not ban member.', 'error'); }
        finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
      });
    }
    const banList = tabBody.querySelector('#mod-ban-list');
    if (banList) {
      banList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-mod-ban-unban]');
        if (!btn) return;
        const uid = btn.dataset.modBanUnban;
        armConfirm(btn.parentElement, {
          question: `Unban this user?`,
          confirmLabel: 'Yes, unban',
          run: async () => {
            try {
              await api('POST', '/api/mod/unban', { user_id: uid, reason: 'Unbanned via website mod panel' });
              showNotification('User unbanned.', 'success');
              await loadBans();
              paintBan();
              return true;
            } catch (err) { showNotification(err.message || 'Could not unban user.', 'error'); return false; }
          },
          restore: () => paintBan(),
        });
      });
    }
  }

  // ---- Clear Messages tab ----------------------------------------------------

  async function loadClearChannels() {
    // channels come from overview
  }

  async function paintClear() {
    if (state.tab !== 'clear' || !tabBody.isConnected) return;
    tabBody.innerHTML = clearTabHTML();
    bindClearEvents();
  }

  function clearTabHTML() {
    const channels = ((state.overview && state.overview.channels) || []);
    const canClear = !!(state.overview && state.overview.permissions && state.overview.permissions.clear);
    return `
      <div class="mod-action-header">
        <h3><i class="bi bi-trash"></i> Clear Messages</h3>
        <p class="mod-muted">Delete messages from a channel. You can search for a member to only clear their messages, or leave it empty to clear everyone's.</p>
      </div>
      ${renderModMemberPicker({ optional: true, label: 'Filter by member (optional)' })}
      <form id="mod-clear-form" class="card mod-card mod-clear-form" novalidate>
        <div class="field">
          <label for="mod-clear-channel"><i class="bi bi-hash"></i> Channel</label>
          <select id="mod-clear-channel">
            ${channels.length ? channels.map(c => `<option value="${esc(c.id)}">${esc(c.name || c.id)}</option>`).join('') : '<option value="">No channels available</option>'}
          </select>
        </div>
        <div class="field">
          <label for="mod-clear-amount"><i class="bi bi-123"></i> Amount</label>
          <input id="mod-clear-amount" type="number" min="1" max="1000" value="100">
          <span class="field-hint">1 to 1000 messages.</span>
        </div>
        <div class="field wide">
          <label for="mod-clear-reason"><i class="bi bi-chat-left-text"></i> Reason (optional)</label>
          <input id="mod-clear-reason" type="text" placeholder="Why are you clearing messages?" maxlength="500">
        </div>
        <div class="form-actions mod-clear-actions">
          <button type="submit" class="btn btn-danger btn-sm"${!canClear ? ' disabled' : ''}><i class="bi bi-trash"></i> Clear Messages</button>
        </div>
      </form>`;
  }

  function bindClearEvents() {
    bindModMemberPicker(tabBody);
    const form = tabBody.querySelector('#mod-clear-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cid = tabBody.querySelector('#mod-clear-channel').value;
      if (!cid) { showNotification('Select a channel first.', 'error'); return; }
      const amount = Number(tabBody.querySelector('#mod-clear-amount').value || 0);
      if (amount < 1 || amount > 1000) { showNotification('Enter an amount between 1 and 1000.', 'error'); return; }
      const reasonEl = tabBody.querySelector('#mod-clear-reason');
      const body = { channel_id: cid, amount, reason: reasonEl ? reasonEl.value : '' };
      const uid = state.memberDetail ? state.memberDetail.member.id : null;
      if (uid) body.user_id = uid;
      const btn = form.querySelector('button[type="submit"]');
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Clearing...';
      try {
        const data = await api('POST', '/api/mod/clear', body);
        showNotification(data.message || 'Messages cleared.', 'success');
      } catch (err) { showNotification(err.message || 'Could not clear messages.', 'error'); }
      finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
    });
  }

  // ---- Nickname tab ----------------------------------------------------------

  async function paintNickname() {
    if (state.tab !== 'nickname' || !tabBody.isConnected) return;
    tabBody.innerHTML = nicknameTabHTML();
    bindNicknameEvents();
  }

  function nicknameTabHTML() {
    const detail = state.memberDetail;
    const canNick = detail ? (detail.permissions.nickname && detail.can_moderate && !detail.is_self) : false;
    return `
      <div class="mod-action-header">
        <h3><i class="bi bi-pencil-square"></i> Change Nickname</h3>
        <p class="mod-muted">Search for a member, then change or reset their server nickname.</p>
      </div>
      ${renderModMemberPicker({ label: 'Select a member' })}
      <form id="mod-nick-form" class="card mod-card mod-nick-form" novalidate>
        <div class="field">
          <label for="mod-nick-new"><i class="bi bi-type-h1"></i> New Nickname</label>
          <input id="mod-nick-new" type="text" maxlength="32" placeholder="Leave blank to reset nickname">
          <span class="field-hint">Up to 32 characters. Leave blank to reset to default.</span>
        </div>
        <div class="form-actions mod-nick-actions">
          <button type="submit" class="btn btn-primary btn-sm"${!canNick ? ' disabled' : ''}><i class="bi bi-pencil"></i> Change Nickname</button>
        </div>
      </form>`;
  }

  function bindNicknameEvents() {
    bindModMemberPicker(tabBody);
    const form = tabBody.querySelector('#mod-nick-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const detail = state.memberDetail;
      if (!detail) { showNotification('Select a member first.', 'error'); return; }
      const uid = detail.member.id;
      const nickname = tabBody.querySelector('#mod-nick-new').value || null;
      const btn = form.querySelector('button[type="submit"]');
      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Changing...';
      try {
        const data = await api('POST', '/api/mod/nick', { user_id: uid, nickname });
        showNotification(data.message || 'Nickname updated.', 'success');
        state.memberDetail = null;
        state.selectedMemberId = null;
        paintNickname();
      } catch (err) { showNotification(err.message || 'Could not change nickname.', 'error'); }
      finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
    });
  }

  // ---- AFK tab ---------------------------------------------------------------

  async function loadAFK() {
    state.error = null;
    try {
      const data = await api('GET', '/api/mod/afk');
      state.afk = Array.isArray(data.afk) ? data.afk : [];
    } catch (err) {
      state.error = err.message || 'Could not load AFK list.';
    }
  }

  function afkTabHTML() {
    if (state.error && !state.afk.length) return errorPanelHTML('Could not load AFK list', state.error, 'mod-afk-retry');
    const detail = state.memberDetail;
    const target = detail ? detail.member : null;
    const targetAfk = detail ? detail.afk : null;
    return `
      <div class="mod-action-header">
        <h3><i class="bi bi-moon"></i> AFK Management <span class="mod-owner-badge">Owner only</span></h3>
        <p class="mod-muted">Only the owner can set or clear AFK status for other members. Members set their own AFK and timezone from <a href="/dashboard" data-link class="owner-inline-link">My Dashboard</a>.</p>
      </div>
      ${renderModMemberPicker({ label: 'Select a member' })}
      <form id="mod-afk-set-form" class="card mod-card mod-afk-set-form" novalidate>
        <div class="field wide">
          <label for="mod-afk-reason"><i class="bi bi-chat-left-text"></i> AFK Reason</label>
          <textarea id="mod-afk-reason" rows="3" placeholder="Why is this member AFK?" maxlength="500">${targetAfk ? esc(targetAfk.reason || '') : ''}</textarea>
        </div>
        <div class="form-actions mod-afk-actions">
          ${targetAfk
        ? `<button type="button" class="btn btn-danger btn-sm" id="mod-afk-clear-target"><i class="bi bi-moon-fill"></i> Clear AFK${target ? ` for ${esc(target.name)}` : ''}</button>`
        : `<button type="submit" class="btn btn-primary btn-sm"${target ? '' : ' disabled'}><i class="bi bi-moon"></i> Set AFK${target ? ` for ${esc(target.name)}` : ''}</button>`}
        </div>
      </form>
      <section class="card mod-card mod-afk-list-card">
        <h3><i class="bi bi-list-ul"></i> AFK Users (${state.afk.length})</h3>
        ${state.afk.length
        ? `<div class="mod-afk-list">${state.afk.map(a => `
          <div class="mod-afk-item">
            <img src="${esc(secureUrl((a.user || {}).avatar || '/logo-128.png'))}" alt="" class="mod-afk-avatar">
            <div class="mod-afk-info">
              <strong>${esc((a.user || {}).name || 'Unknown')}</strong>
              <span class="mod-afk-id">${esc(a.id)}</span>
              <p class="mod-afk-reason">${esc(a.reason || 'AFK')}</p>
              ${a.original_nick ? `<span class="mod-muted">Original nick: ${esc(a.original_nick)}</span>` : ''}
            </div>
            <button type="button" class="btn btn-ghost btn-sm mod-afk-clear" data-mod-afk-clear="${esc(a.id)}"><i class="bi bi-moon-fill"></i> Clear</button>
          </div>`).join('')}</div>`
        : '<p class="mod-muted">No users are currently AFK.</p>'}
        ${state.afk.length ? `<div class="mod-afk-actions"><button type="button" class="btn btn-danger btn-sm" id="mod-afk-clear-all"><i class="bi bi-moon-fill"></i> Clear All AFK</button></div>` : ''}
      </section>`;
  }

  async function paintAFK() {
    if (state.tab !== 'afk' || !tabBody.isConnected) return;
    if (!state.afk.length && !state.error) await loadAFK();
    if (state.tab !== 'afk' || !tabBody.isConnected) return;
    tabBody.innerHTML = afkTabHTML();
    bindAFKEvents();
  }

  function bindAFKEvents() {
    bindModMemberPicker(tabBody);
    const retry = tabBody.querySelector('#mod-afk-retry');
    if (retry) retry.addEventListener('click', async () => { state.error = null; await loadAFK(); paintAFK(); });
    tabBody.querySelectorAll('[data-mod-afk-clear]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.modAfkClear;
        armConfirm(btn.parentElement, {
          question: `Clear AFK status for this member?`,
          confirmLabel: 'Yes, clear',
          run: async () => {
            try {
              await api('POST', '/api/mod/afk/clear', { user_id: uid });
              showNotification('AFK status cleared.', 'success');
              await loadAFK();
              paintAFK();
              return true;
            } catch (err) { showNotification(err.message || 'Could not clear AFK.', 'error'); return false; }
          },
          restore: () => paintAFK(),
        });
      });
    });
    const clearAll = tabBody.querySelector('#mod-afk-clear-all');
    if (clearAll) {
      clearAll.addEventListener('click', () => {
        armConfirm(clearAll.parentElement, {
          question: `Clear AFK status for ${state.afk.length} member(s)?`,
          confirmLabel: 'Yes, clear all',
          run: async () => {
            try {
              await api('POST', '/api/mod/afk/clear-all');
              showNotification(`Cleared AFK for ${state.afk.length} member(s).`, 'success');
              state.memberDetail = null;
              state.selectedMemberId = null;
              await loadAFK();
              paintAFK();
              return true;
            } catch (err) { showNotification(err.message || 'Could not clear AFK.', 'error'); return false; }
          },
          restore: () => paintAFK(),
        });
      });
    }
    const afkForm = tabBody.querySelector('#mod-afk-set-form');
    if (afkForm) {
      const reasonEl = tabBody.querySelector('#mod-afk-reason');
      afkForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const detail = state.memberDetail;
        if (!detail) { showNotification('Select a member first.', 'error'); return; }
        const targetUid = detail.member.id;
        const reason = reasonEl ? reasonEl.value.trim() : '';
        if (!reason) { showNotification('Enter an AFK reason.', 'error'); return; }
        const btn = afkForm.querySelector('button[type="submit"]');
        const original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Setting...';
        try {
          await api('POST', '/api/mod/afk/set', { user_id: targetUid, afk_reason: reason });
          showNotification(`AFK status set for ${detail.member.name}.`, 'success');
          state.memberDetail = null;
          state.selectedMemberId = null;
          await loadAFK();
          paintAFK();
        } catch (err) { showNotification(err.message || 'Could not set AFK status.', 'error'); }
        finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = original; } }
      });
    }
    const clearTargetBtn = tabBody.querySelector('#mod-afk-clear-target');
    if (clearTargetBtn) {
      clearTargetBtn.addEventListener('click', async () => {
        const detail = state.memberDetail;
        if (!detail) return;
        armConfirm(clearTargetBtn.parentElement, {
          question: `Clear AFK status for ${detail.member.name}?`,
          confirmLabel: 'Yes, clear',
          run: async () => {
            try {
              await api('POST', '/api/mod/afk/clear', { user_id: detail.member.id });
              showNotification(`AFK status cleared for ${detail.member.name}.`, 'success');
              state.memberDetail = null;
              state.selectedMemberId = null;
              await loadAFK();
              paintAFK();
              return true;
            } catch (err) { showNotification(err.message || 'Could not clear AFK status.', 'error'); return false; }
          },
          restore: () => paintAFK(),
        });
      });
    }
  }

  // ---- refresh ---------------------------------------------------------------

  async function refreshOverview(silent) {
    try {
      const data = await api('GET', '/api/mod/overview');
      if (!container.isConnected) return false;
      state.overview = data;
      updateStatusStrip();
      if (state.tab === 'members') {
        await loadModMembers(state.modPage || 1);
        if (state.tab === 'members' && container.isConnected) refreshModMemberResults();
      }
      if (state.tab === 'afk') loadAFK();
      return true;
    } catch (err) {
      if (!silent) showNotification(err.message || 'Could not refresh mod panel.', 'error');
      return false;
    }
  }

  const refreshBtn = container.querySelector('#mod-refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      const original = refreshBtn.innerHTML;
      refreshBtn.disabled = true;
      refreshBtn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Refreshing...';
      await refreshOverview(false);
      refreshBtn.disabled = false;
      refreshBtn.innerHTML = original;
    });
  }

  updateStatusStrip();
  paintTab();
  addPageTimer(() => refreshOverview(true), 30000);
}

// -- PAGE: AUTH CALLBACK (error state) -----------------------

function renderAuthCallback(container) {
  const params = new URLSearchParams(location.search);
  const code = params.get('error') || 'failed';
  const messages = {
    not_member: 'You need to be a member of the Area 69 Discord server to log in. Join the server first, then try again.',
    cancelled: 'Discord login was cancelled. You can try again whenever you are ready.',
    invalid_state: 'That login link expired or was already used. Please try logging in again.',
    oauth_failed: 'Discord login failed. Please try logging in again.',
    failed: 'Something went wrong while logging in. Please try again.',
  };
  const message = messages[code] || messages.failed;
  renderMessagePanel(container, 'Discord Login', message, '/', 'Back to Home');
}

// -- PAGE: FAQ -----------------------------------------------

function renderFAQ(container) {
  const faqs = [
    { q: 'How do I join Area 69?', a: 'Click the "Join Discord" button in the navigation bar or on the homepage. It will take you directly to our server invite.' },
    { q: 'Is the server free to join?', a: 'Yes, joining and participating in Area 69 is completely free. No subscriptions, no paywalls.' },
    { q: 'What kind of community is this?', a: 'We are a chill, unrestricted space built around gaming, memes, and real conversations. No heavy moderation, just respect and good vibes.' },
    { q: 'How can I become a staff member?', a: 'We recruit from active, helpful community members. Stay engaged, help others out, and keep an eye out for staff application announcements.' },
    { q: 'Where do I get support or help?', a: 'Inside the server, ping a Staff member in the help channels. For website-related questions, you can reach out to the Owner directly.' }
  ];

  container.innerHTML = `
    <div class="page-section">
      <div class="section-header">
        <span class="section-eyebrow">Need Help?</span>
        <h2 class="section-title">Frequently Asked Questions</h2>
        <p class="section-subtitle">Quick answers to the most common questions about Area 69.</p>
      </div>
      <div class="faq-list">
        ${faqs.map((f, i) => `
          <div class="faq-item">
            <button type="button" class="faq-question" aria-expanded="false" aria-controls="faq-answer-${i}">
              <span>${f.q}</span>
              <i class="bi bi-chevron-down"></i>
            </button>
            <div class="faq-answer" id="faq-answer-${i}"><p>${f.a}</p></div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.parentElement;
      const isOpen = item.classList.contains('open');
      container.querySelectorAll('.faq-item').forEach(i => {
        i.classList.remove('open');
        const q = i.querySelector('.faq-question');
        if (q) q.setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });
}

// -- PAGE: SUPPORT -------------------------------------------

function renderSupport(container) {
  container.innerHTML = `
    <div class="page-section">
      <div class="support-banner">
        <div class="support-banner-icon"><i class="bi bi-heart-fill"></i></div>
        <h2>Support Area 69</h2>
        <p>Area 69 is built by the community, and every bit of support helps us continue improving the server and creating a better place for everyone. Your contribution goes directly toward making the server bigger and better.</p>
        <a href="https://www.buymemomo.com/unknown" target="_blank" rel="noreferrer" class="btn btn-support">
          <i class="bi bi-fork-knife"></i> Buy Me a Momo
        </a>
      </div>

      <div class="support-cards">
        <div class="support-item">
          <div class="support-item-icon"><i class="bi bi-server"></i></div>
          <h4>Server Perks & Maintenance</h4>
          <p>Your support helps us maintain and improve Area 69's server perks, including boosts, custom features, server upgrades, and other improvements that enhance the community experience.</p>
        </div>
        <div class="support-item">
          <div class="support-item-icon"><i class="bi bi-gift"></i></div>
          <h4>Community Giveaways</h4>
          <p>Support helps us host giveaways and special community events, giving members more opportunities to participate, have fun, and enjoy rewards together.</p>
        </div>
        <div class="support-item">
          <div class="support-item-icon"><i class="bi bi-lightbulb"></i></div>
          <h4>Future Improvements</h4>
          <p>Your support helps us bring new ideas to life, improve existing features, and continue building a better experience for the Area 69 community.</p>
        </div>
      </div>

      <div class="support-cta-row">
        <div>
          <p style="font-family:var(--font-mono); font-size:0.7rem; letter-spacing:0.12em; text-transform:uppercase; color:var(--text-dim); margin-bottom:0.4rem;">Contribute</p>
          <h3 style="font-size:1.25rem; font-weight:700; margin-bottom:0.2rem;">Buy Me a Momo</h3>
          <p style="color:var(--text-muted); font-size:0.9rem;">Your support directly impacts the future of Area 69.</p>
        </div>
        <a href="https://www.buymemomo.com/unknown" target="_blank" rel="noreferrer" class="btn btn-support" style="flex-shrink:0;">
          <i class="bi bi-fork-knife"></i> Buy Me a Momo
        </a>
      </div>
    </div>
  `;
}

// -- PAGE: 404 -----------------------------------------------

function renderNotFound(container) {
  container.innerHTML = `
    <div class="not-found-wrap">
      <div class="not-found-code">404</div>
      <h2 style="font-size:1.5rem; font-weight:700; margin-bottom:0.5rem;">Page Not Found</h2>
      <p style="color:var(--text-muted); max-width:380px; margin-bottom:2rem;">The coordinates you entered don't match any known sector. Return to Home.</p>
      <a href="/" class="btn btn-primary" data-link>
        <i class="bi bi-arrow-left"></i> Return to Home
      </a>
    </div>
  `;
}

// -- INIT ----------------------------------------------------

document.addEventListener('DOMContentLoaded', async () => {
  initParticles();
  try {
    await Auth.refresh();
  } catch (e) {
    console.warn('Auth refresh failed (backend may not be running):', e);
    Auth.clear();
  }
  renderNavbar();
  renderFooter();

  document.body.addEventListener('click', e => {
    const hashLink = e.target.closest('a[href^="#"]');
    if (hashLink) {
      const href = hashLink.getAttribute('href');
      if (href && href.length > 1) {
        const el = document.getElementById(decodeURIComponent(href.slice(1)));
        if (el) {
          e.preventDefault();
          closeMobileNav();
          if (location.hash !== href) history.replaceState(null, null, location.pathname + location.search + href);
          scrollToHashTarget(href);
          return;
        }
      }
    }
    const target = e.target.closest('[data-link]');
    if (target) {
      const url = target.getAttribute('href') || target.getAttribute('data-href');
      if (!url) return;
      e.preventDefault();
      closeMobileNav();
      navigateTo(url);
      return;
    }
    if (!e.target.closest('#nav-community')) closeNavDropdown();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeMobileNav();
      closeNavDropdown();
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const el = e.target;
      if (el && el.matches && el.matches('[data-link][data-href]')) {
        e.preventDefault();
        closeMobileNav();
        navigateTo(el.getAttribute('data-href'));
      }
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1240) closeMobileNav();
  });

  const syncNavScroll = () => {
    const nav = document.querySelector('.navbar');
    if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  syncNavScroll();
  window.addEventListener('scroll', syncNavScroll, { passive: true });

  window.addEventListener('popstate', () => {
    if (currentPath() === lastRenderedPath && location.hash) {
      scrollToHashTarget();
      return;
    }
    router();
  });
  window.addEventListener('hashchange', () => {
    if (currentPath() === lastRenderedPath) {
      if (location.hash) scrollToHashTarget();
      return;
    }
    router();
  });

  await router();
  if (location.hash) {
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToHashTarget(location.hash)));
  }
  startEventPoller();
});

// -- JOIN EVENT POLLER ----------------------------------------

function startEventPoller() {
  // Start 10s in the past to avoid missing events due to clock skew
  let lastSeen = Math.floor(Date.now() / 1000) - 10;

  async function poll() {
    try {
      const res = await fetch(`${API_BASE}/api/events?since=${lastSeen}`);
      if (!res.ok) return;
      const data = await res.json();
      console.log('[Area69] Events poll:', data.events.length, 'new join(s)');
      lastSeen = data.now;

      for (const ev of data.events) {
        showJoinNotification(ev);
        await new Promise(r => setTimeout(r, 800));
      }
    } catch (err) {
      console.warn('[Area69] Events poll failed:', err);
    }
  }

  poll();
  setInterval(poll, 10000); // every 10 seconds
}

function showJoinNotification(member) {
  const container = document.getElementById('notification-container');
  if (!container) return;
  const notif = document.createElement('div');
  notif.className = 'notification';
  notif.innerHTML = `
    <img src="${esc(secureUrl(member.avatar || '/logo-128.png'))}" class="notif-avatar" alt="${esc(member.name)}" loading="lazy">
    <div class="notif-text">
      <span class="notif-label">New Member</span>
      <strong>${esc(member.name)}</strong>
      <span>just joined Area 69</span>
    </div>
  `;
  container.appendChild(notif);
  setTimeout(() => notif.classList.add('show'), 60);
  setTimeout(() => {
    notif.classList.remove('show');
    setTimeout(() => notif.remove(), 420);
  }, 6000);
}

// -- BUTTON HOVER GLOW ----------------------------------------

function attachBtnListeners() {
  document.querySelectorAll('.btn').forEach(btn => {
    if (btn.dataset.glowBound === '1') return;
    btn.dataset.glowBound = '1';
    btn.addEventListener('mousemove', e => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--px', `${((e.clientX - r.left) / r.width) * 100}%`);
      btn.style.setProperty('--py', `${((e.clientY - r.top) / r.height) * 100}%`);
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.removeProperty('--px');
      btn.style.removeProperty('--py');
    });
  });
}

// -- PARTICLES ------------------------------------------------

function initParticles() {
  const field = document.querySelector('.particle-field');
  if (!field) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const count = window.innerWidth > 1024 ? 32 : 18;
  for (let i = 0; i < count; i++) field.appendChild(createParticle());
}

function createParticle() {
  const p = document.createElement('span');
  p.className = 'particle';
  p.style.setProperty('--size', `${(Math.random() * 4 + 2).toFixed(2)}px`);
  p.style.setProperty('--top', `${Math.random() * 100}%`);
  p.style.setProperty('--left', `${Math.random() * 100}%`);
  p.style.setProperty('--duration', `${(Math.random() * 10 + 12).toFixed(2)}s`);
  p.style.setProperty('--delay', `${(Math.random() * 6).toFixed(2)}s`);
  p.style.setProperty('--dx', `${(Math.random() * 80 - 40).toFixed(1)}px`);
  p.style.setProperty('--dy', `${(Math.random() * -130).toFixed(1)}px`);
  return p;
}