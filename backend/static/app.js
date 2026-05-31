/* NeuralBrowse Dashboard JS */
const API = '';
let token = localStorage.getItem('nb_token');
let currentUser = JSON.parse(localStorage.getItem('nb_user') || 'null');

// ── Extension auth bridge ────────────────────────────────────────────────────
// The web app gets the extension ID dynamically when the extension opens the login page.
function notifyExtension(token, user) {
  const extId = localStorage.getItem('nb_ext_id');
  console.log('[NeuralBrowse] notifyExtension called. extId:', extId, 'chrome exists?', typeof chrome !== 'undefined', 'chrome.runtime exists?', !!(typeof chrome !== 'undefined' && chrome.runtime));
  
  // Method 1: direct chrome.runtime.sendMessage (requires externally_connectable in manifest)
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage && extId) {
    try {
      console.log('[NeuralBrowse] Attempting to send message to extension:', extId);
      chrome.runtime.sendMessage(extId, {
        type: 'AUTH_SUCCESS',
        token: token,
        user: user
      }, (resp) => {
        if (chrome.runtime.lastError) {
          console.error('[NeuralBrowse] Extension message failed:', chrome.runtime.lastError.message);
        } else {
          console.log('[NeuralBrowse] Auth sent to extension successfully:', resp);
        }
      });
    } catch(e) {
      console.error('[NeuralBrowse] chrome.runtime.sendMessage exception:', e);
    }
  } else {
    console.warn('[NeuralBrowse] chrome.runtime.sendMessage not available or missing extId. Using postMessage fallback.');
  }
  
  // Method 2: postMessage fallback (works if content script is present)
  window.postMessage({ type: 'NEURALBROWSE_AUTH_SUCCESS', token, user }, '*');
}
// ────────────────────────────────────────────────────────────────────────────

// Cached data
let cachedEffects = [];
let cachedAnnotations = [];
let cachedSummaries = [];
let cachedHistory = [];
let activeFilter = 'all';

/* ===== INIT ===== */
document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const isExtensionRequest = params.get('ext') === '1';
  
  if (params.get('extId')) {
    localStorage.setItem('nb_ext_id', params.get('extId'));
  }

  if (token && currentUser) {
    showDashboard();
    // If the extension opened this page but we're already logged in,
    // sync the existing session back to the extension immediately.
    if (isExtensionRequest) {
      console.log('[NeuralBrowse] Already logged in. Syncing session to extension...');
      notifyExtension(token, currentUser);
    }
    
    // Restore preferred image view mode
    const savedView = localStorage.getItem('nb_image_view') || 'grid';
    setImageView(savedView);
  } else {
    showLanding();
    if (isExtensionRequest) openModal('login');
  }
  bindAll();
});

window.addEventListener('scroll', () => {
  const nb = document.getElementById('navbar');
  if (nb) nb.classList.toggle('scrolled', window.scrollY > 40);
});

function bindAll() {
  // Auth buttons
  const el = (id) => document.getElementById(id);
  el('btn-login-nav')?.addEventListener('click', () => openModal('login'));
  el('btn-register-nav')?.addEventListener('click', () => openModal('register'));
  el('btn-hero-start')?.addEventListener('click', () => openModal('register'));
  el('btn-hero-learn')?.addEventListener('click', () => {
    document.getElementById('features')?.scrollIntoView({behavior:'smooth'});
  });
  el('btn-logout-dash')?.addEventListener('click', logout);
  el('modal-close')?.addEventListener('click', closeModal);
  el('modal-overlay')?.addEventListener('click', e => { if (e.target.id === 'modal-overlay') closeModal(); });

  // Modal tabs
  document.querySelectorAll('.modal-tab').forEach(t => {
    t.addEventListener('click', () => switchModalTab(t.dataset.tab));
  });

  // Auth forms
  el('login-form')?.addEventListener('submit', handleLogin);
  el('register-form')?.addEventListener('submit', handleRegister);

  // Dashboard tabs
  document.querySelectorAll('.dash-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchDashTab(btn.dataset.dashTab));
  });

  // Quick actions
  document.querySelectorAll('.quick-btn[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => switchDashTab(btn.dataset.goto));
  });
  el('qa-export')?.addEventListener('click', exportPDF);
  el('btn-export-pdf')?.addEventListener('click', exportPDF);
  el('btn-refresh')?.addEventListener('click', refreshAll);

  // Image viewer
  el('img-viewer-close')?.addEventListener('click', closeImageViewer);
  el('image-viewer-modal')?.addEventListener('click', e => {
    if (e.target.id === 'image-viewer-modal') closeImageViewer();
  });

  // Keyboard
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeImageViewer(); closeModal(); }
  });

  // View toggle
  el('view-grid')?.addEventListener('click', () => setImageView('grid'));
  el('view-list')?.addEventListener('click', () => setImageView('list'));

  // History filters
  document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      activeFilter = pill.dataset.filter;
      renderHistory();
    });
  });

  // Search
  el('dash-search')?.addEventListener('input', handleSearch);

  // RAG query
  el('rag-submit')?.addEventListener('click', submitRAGQuery);
  el('rag-input')?.addEventListener('keydown', e => { if(e.key==='Enter') submitRAGQuery(); });

  // RAG upload
  el('rag-upload-btn')?.addEventListener('click', uploadRAGDocument);
  el('rag-file-input')?.addEventListener('change', handleFileUpload);

  // Image download & nav
  el('img-download-btn')?.addEventListener('click', downloadCurrentImage);
  el('img-prev')?.addEventListener('click', () => navigateImage(-1));
  el('img-next')?.addEventListener('click', () => navigateImage(1));

  // Keyboard nav for images
  document.addEventListener('keydown', e => {
    if (document.getElementById('image-viewer-modal')?.classList.contains('active')) {
      if (e.key === 'ArrowLeft') navigateImage(-1);
      else if (e.key === 'ArrowRight') navigateImage(1);
    }
  });
}

/* ===== AUTH ===== */
const overlay = document.getElementById('modal-overlay');
function openModal(tab = 'login') { overlay?.classList.add('active'); switchModalTab(tab); }
function closeModal() { overlay?.classList.remove('active'); }
function switchModalTab(tab) {
  document.querySelectorAll('.modal-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.getElementById('panel-login')?.classList.toggle('hidden', tab !== 'login');
  document.getElementById('panel-register')?.classList.toggle('hidden', tab !== 'register');
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-login-submit');
  const err = document.getElementById('login-error');
  err.textContent = ''; btn.disabled = true; btn.textContent = 'Signing in\u2026';
  try {
    const res = await fetch(`${API}/api/users/login`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({email: document.getElementById('login-email').value.trim(), password: document.getElementById('login-password').value})
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.detail || data.error || 'Login failed');
    saveAuth(data.token, data.user);
    closeModal();
    showToast('Welcome back! \ud83c\udf89', 'success');
    showDashboard();
  } catch(er) { err.textContent = er.message; }
  finally { btn.disabled = false; btn.textContent = 'Sign In'; }
}

async function handleRegister(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-register-submit');
  const err = document.getElementById('reg-error');
  err.textContent = ''; btn.disabled = true; btn.textContent = 'Creating\u2026';
  try {
    const res = await fetch(`${API}/api/users/register`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({email: document.getElementById('reg-email').value.trim(), password: document.getElementById('reg-password').value})
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.detail || data.error || 'Registration failed');
    saveAuth(data.token, data.user);
    closeModal();
    showToast('Account created! \ud83d\ude80', 'success');
    showDashboard();
  } catch(er) { err.textContent = er.message; }
  finally { btn.disabled = false; btn.textContent = 'Create Account'; }
}

function saveAuth(t, user) {
  token = t; currentUser = user;
  localStorage.setItem('nb_token', t);
  localStorage.setItem('nb_user', JSON.stringify(user));
  notifyExtension(t, user);
}

function logout() {
  token = null; currentUser = null;
  localStorage.removeItem('nb_token'); localStorage.removeItem('nb_user');
  showLanding();
  showToast('Logged out', 'success');
}

function authHeaders() { return {'Authorization':`Bearer ${token}`, 'Content-Type':'application/json'}; }

/* ===== VIEW SWITCHING ===== */
function showLanding() {
  document.getElementById('landing-page')?.classList.remove('hidden');
  document.getElementById('dashboard')?.classList.add('hidden');
}
function showDashboard() {
  document.getElementById('landing-page')?.classList.add('hidden');
  document.getElementById('dashboard')?.classList.remove('hidden');
  if (currentUser) {
    const emailEl = document.getElementById('dashboard-user-email');
    if (emailEl) emailEl.textContent = currentUser.email;
    const initEl = document.getElementById('user-initial');
    if (initEl) initEl.textContent = (currentUser.email || 'U')[0].toUpperCase();
  }
  refreshAll();
}

/* ===== DASHBOARD TABS ===== */
function switchDashTab(tabId) {
  document.querySelectorAll('.dash-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.dashTab === tabId));
  document.querySelectorAll('.dash-tab-pane').forEach(p => p.classList.remove('active'));
  const pane = document.getElementById(`dash-tab-${tabId}`);
  if (pane) pane.classList.add('active');
  const title = document.getElementById('dash-title');
  if (title) {
    const labels = {overview:'Overview',effects:'Page Effects',images:'Images',summaries:'Summaries',history:'History',links:'Saved Links',rag:'RAG / Documents',snapshots:'Snapshots'};
    title.textContent = labels[tabId] || tabId;
  }
  const searchWrap = document.getElementById('search-wrap');
  if (searchWrap) searchWrap.style.display = ['effects','images','summaries','history','links','snapshots'].includes(tabId) ? '' : 'none';
}

async function refreshAll() {
  await Promise.all([loadEffects(), loadAnnotations(), loadSummaries(), loadHistory(), loadLinks(), loadRecentActivity(), loadRAGFields(), loadSnapshots()]);
  updateOverviewStats();
}

/* ===== LOAD DATA ===== */
async function loadEffects() {
  const el = document.getElementById('effects-list');
  try {
    const res = await fetch(`${API}/api/user/effects`, {headers: authHeaders()});
    if (res.status === 401) { logout(); return; }
    const data = await res.json();
    cachedEffects = data.data || [];
    document.getElementById('effects-count').textContent = cachedEffects.length;
    document.getElementById('cnt-effects').textContent = cachedEffects.length;
    renderEffectsList();
  } catch(e) { el.innerHTML = '<div class="empty-state">Failed to load effects.</div>'; }
}

function renderEffectsList(filter = '') {
  const el = document.getElementById('effects-list');
  let items = cachedEffects;
  if (filter) items = items.filter(e => e.page_url.toLowerCase().includes(filter));
  if (!items.length) { el.innerHTML = '<div class="empty-state">No effects found.</div>'; return; }
  el.innerHTML = items.map((e, i) => {
    let domain = 'unknown';
    try { domain = new URL(e.page_url).hostname; } catch(_) {}
    const count = (e.effects || []).length;
    return `<div class="item-card" data-idx="${i}" onclick="showEffectDetail(${i})">
      <div class="item-card-url">\ud83d\udd17 ${domain}</div>
      <div class="item-card-sub">${e.page_url}</div>
      <div class="item-card-meta">
        <span class="pill">\u26a1 ${count} effects</span>
        <span style="margin-left:auto">${fmtDate(e.created_at)}</span>
      </div>
    </div>`;
  }).join('');
}

window.showEffectDetail = function(idx) {
  const e = cachedEffects[idx];
  if (!e) return;
  // Highlight active
  document.querySelectorAll('#effects-list .item-card').forEach((c,i) => c.classList.toggle('active', i===idx));
  const pane = document.getElementById('effect-detail-pane');
  let domain = 'unknown';
  try { domain = new URL(e.page_url).hostname; } catch(_) {}

  let effectsHtml = '';
  if (e.effects && e.effects.length > 0) {
    const grouped = {};
    e.effects.forEach(eff => {
      const type = (eff && typeof eff === 'object') ? (eff.type || 'unknown') : (Array.isArray(eff) && eff.length > 1 ? eff[1] : 'unknown');
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(eff);
    });
    for (const [type, list] of Object.entries(grouped)) {
      const icons = {highlight:'\ud83c\udfa8',colorize:'\ud83c\udfad',remove:'\ud83e\uddf9',summary:'\ud83d\udcdd'};
      effectsHtml += `<div class="detail-section"><h4>${icons[type]||'\u26a1'} ${type.charAt(0).toUpperCase()+type.slice(1)} <span class="pill">${list.length}</span></h4>`;
      effectsHtml += list.map(eff => {
        const target = (eff && typeof eff === 'object') ? (eff.target||'') : (Array.isArray(eff) ? (eff[0]||'') : '');
        const value = (eff && typeof eff === 'object') ? (eff.value||eff.content||'Applied') : (Array.isArray(eff) && eff.length>2 ? eff[2] : 'Applied');
        return `<div class="effect-block"><span style="color:var(--text-muted)">Target:</span> ${target}\n<span style="color:var(--text-muted)">Value:</span> ${value}</div>`;
      }).join('');
      effectsHtml += '</div>';
    }
  } else {
    effectsHtml = '<div class="empty-state">No specific effects recorded.</div>';
  }

  const snapshotUrl = `${API}/api/page-snapshot?page_url=${encodeURIComponent(e.page_url)}&token=${token}`;
  pane.innerHTML = `
    <div class="detail-header">
      <div class="detail-title">${domain}</div>
      <div class="detail-meta">
        <a href="${e.page_url}" target="_blank">${e.page_url}</a><br>
        Saved on ${new Date(e.created_at).toLocaleString()} \u00b7 ID: ${e.effect_id}
      </div>
      <button class="snapshot-btn" onclick="window.open('${snapshotUrl}','_blank')">\ud83d\ude80 Open Snapshot with Effects</button>
    </div>
    ${effectsHtml}
  `;
};

async function loadAnnotations() {
  const el = document.getElementById('annotations-list');
  try {
    const res = await fetch(`${API}/api/image-annotations`, {headers: authHeaders()});
    if (res.status === 401) { logout(); return; }
    const data = await res.json();
    cachedAnnotations = (data.success && data.data) ? data.data : [];
    document.getElementById('images-count').textContent = `${cachedAnnotations.length} images`;
    document.getElementById('cnt-images').textContent = cachedAnnotations.length;
    renderImages();
  } catch(e) { el.innerHTML = '<div class="empty-state">Failed to load images.</div>'; }
}

function renderImages(filter = '') {
  const el = document.getElementById('annotations-list');
  let items = cachedAnnotations;
  if (filter) items = items.filter(a => (a.page_url+' '+a.annotation_text+' '+(a.tags||[]).join(' ')).toLowerCase().includes(filter));
  if (!items.length) { el.innerHTML = '<div class="empty-state">No images found.</div>'; return; }

  // Build flat index for prev/next navigation
  window._imageList = items.map(a => ({src: a.image_url, caption: a.annotation_text || ''}));

  // Group by domain
  const groups = {};
  items.forEach((a, globalIdx) => {
    let domain = 'unknown'; try { domain = new URL(a.page_url).hostname; } catch(_) {}
    if (!groups[domain]) groups[domain] = [];
    groups[domain].push({...a, _idx: globalIdx});
  });

  let html = '';
  for (const [domain, list] of Object.entries(groups)) {
    html += `<div class="image-group">
      <div class="image-group-header">
        <span>🌐</span>
        <span class="image-group-domain">${domain}</span>
        <span class="image-group-count">${list.length} image${list.length>1?'s':''}</span>
      </div>
      <div class="image-group-grid">`;
    html += list.map(a => {
      const tags = (a.tags || []).map(t => `<span class="image-tag">${t}</span>`).join('');
      const escapedText = (a.annotation_text||'').replace(/'/g,"\\'").replace(/"/g,'&quot;');
      const annotationHtml = a.annotation_text ? `<p class="image-annotation-text">\ud83d\udcdd "${a.annotation_text}"</p>` : '<p class="image-annotation-text" style="opacity:.4">No annotation</p>';
      return `<div class="image-card">
        <img class="image-card-img" src="${a.image_url}" alt="${a.image_alt||'Image'}" onerror="this.style.display='none'" onclick="openImageViewerAt(${a._idx})">
        <div class="image-card-body">
          ${annotationHtml}
          ${tags ? `<div class="image-card-tags">${tags}</div>` : ''}
          <div class="image-card-footer">
            <a href="${a.page_url}" target="_blank">${domain}</a>
            <span>${fmtDate(a.created_at)}</span>
          </div>
        </div>
        <div class="image-card-actions">
          <button class="img-action-btn" onclick="openImageViewerAt(${a._idx})">\ud83d\udd0d View</button>
          <button class="img-action-btn" onclick="downloadImage('${a.image_url}')">\u2b07 Download</button>
        </div>
      </div>`;
    }).join('');
    html += '</div></div>';
  }
  el.innerHTML = html;
}

function setImageView(mode) {
  const el = document.getElementById('annotations-list');
  document.getElementById('view-grid')?.classList.toggle('active', mode==='grid');
  document.getElementById('view-list')?.classList.toggle('active', mode==='list');
  el.classList.toggle('images-list', mode==='list');
  // Grid layout is now the default via .image-group-grid CSS, so no need for an extra class.
  localStorage.setItem('nb_image_view', mode);
}

async function loadSummaries() {
  const el = document.getElementById('summaries-list');
  try {
    const res = await fetch(`${API}/api/summaries`, {headers: authHeaders()});
    if (res.status === 401) { logout(); return; }
    const data = await res.json();
    cachedSummaries = (data.success && data.data) ? data.data : [];
    document.getElementById('cnt-summaries').textContent = cachedSummaries.length;
    renderSummaries();
  } catch(e) { el.innerHTML = '<div class="empty-state">Failed to load summaries.</div>'; }
}

function renderSummaries(filter = '') {
  const el = document.getElementById('summaries-list');
  let items = cachedSummaries;
  if (filter) items = items.filter(s => (s.page_url+' '+s.content+' '+s.task_type).toLowerCase().includes(filter));
  if (!items.length) { el.innerHTML = '<div class="empty-state">No summaries yet.</div>'; return; }
  el.innerHTML = items.map((s,i) => {
    let domain = ''; try { domain = new URL(s.page_url).hostname; } catch(_) {}
    const content = s.content || '';
    const isLong = content.length > 200;
    return `<div class="summary-card">
      <div class="summary-card-header">
        <span class="summary-card-type">${s.task_type||'summary'}</span>
        <span class="summary-card-url" title="${s.page_url}">${domain}</span>
        <a href="${s.page_url}" target="_blank" class="summary-card-url" style="margin-left:auto;font-size:.72rem">🔗 Open page</a>
      </div>
      <div class="summary-card-content" id="summary-content-${i}">${content}</div>
      ${isLong ? `<button class="summary-expand-btn" onclick="toggleSummary(${i})">▼ Read more</button>` : ''}
      <div class="summary-card-date">${fmtDate(s.created_at)}${s.language ? ` · ${s.language}` : ''}</div>
    </div>`;
  }).join('');
}

window.toggleSummary = function(idx) {
  const el = document.getElementById(`summary-content-${idx}`);
  const btn = el?.nextElementSibling;
  if (!el || !btn) return;
  const expanded = el.classList.toggle('expanded');
  btn.textContent = expanded ? '▲ Show less' : '▼ Read more';
};

async function loadHistory() {
  const el = document.getElementById('history-list');
  try {
    const res = await fetch(`${API}/api/history`, {headers: authHeaders()});
    if (res.status === 401) { logout(); return; }
    const data = await res.json();
    cachedHistory = (data.success && data.data) ? data.data : [];
    document.getElementById('cnt-history').textContent = cachedHistory.length;
    renderHistory();
  } catch(e) { el.innerHTML = '<div class="empty-state">Failed to load history.</div>'; }
}

function renderHistory(filter = '') {
  const el = document.getElementById('history-list');
  let items = cachedHistory;
  if (activeFilter !== 'all') items = items.filter(h => h.type === activeFilter);
  if (filter) items = items.filter(h => (h.title+' '+h.subtitle).toLowerCase().includes(filter));
  if (!items.length) { el.innerHTML = '<div class="empty-state">No activity found.</div>'; return; }

  // Group by day
  const days = {};
  items.forEach(h => {
    const day = h.created_at ? h.created_at.split('T')[0] : 'Unknown';
    if (!days[day]) days[day] = [];
    days[day].push(h);
  });

  let html = '';
  for (const [day, list] of Object.entries(days)) {
    const dateLabel = new Date(day).toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
    html += `<div class="timeline-day"><div class="timeline-date">${dateLabel}</div>`;
    html += list.map(h => {
      let domain = ''; try { domain = new URL(h.page_url || h.title).hostname; } catch(_) { domain = h.title; }
      const time = h.created_at ? new Date(h.created_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}) : '';
      return `<div class="timeline-item type-${h.type}">
        <div class="timeline-item-header">
          <span class="timeline-item-icon">${h.icon||'\u26a1'}</span>
          <span class="timeline-item-title">${domain}</span>
          <span class="timeline-item-time">${time}</span>
        </div>
        <div class="timeline-item-sub">${h.subtitle||''}</div>
      </div>`;
    }).join('');
    html += '</div>';
  }
  el.innerHTML = html;
}

async function loadLinks() {
  const el = document.getElementById('links-list');
  try {
    const [effectsRes, annotationsRes] = await Promise.all([
      fetch(`${API}/api/user/effects`, {headers: authHeaders()}),
      fetch(`${API}/api/image-annotations`, {headers: authHeaders()})
    ]);
    const effects = effectsRes.ok ? await effectsRes.json() : {data:[]};
    const annotations = annotationsRes.ok ? await annotationsRes.json() : {data:[]};

    const urlData = new Map();
    (effects.data||[]).forEach(e => {
      if (!e.page_url) return;
      if (!urlData.has(e.page_url)) urlData.set(e.page_url, {ec:0,ac:0,last:0});
      const d = urlData.get(e.page_url);
      d.ec++; d.last = Math.max(d.last, new Date(e.created_at).getTime());
    });
    (annotations.data||[]).forEach(a => {
      if (!a.page_url) return;
      if (!urlData.has(a.page_url)) urlData.set(a.page_url, {ec:0,ac:0,last:0});
      const d = urlData.get(a.page_url);
      d.ac++; d.last = Math.max(d.last, new Date(a.created_at).getTime());
    });

    const sorted = Array.from(urlData.entries()).sort(([,a],[,b]) => b.last-a.last);
    document.getElementById('cnt-links').textContent = sorted.length;

    if (!sorted.length) { el.innerHTML = '<div class="empty-state">No saved links yet.</div>'; return; }
    el.innerHTML = sorted.map(([url, d]) => {
      let domain = ''; try { domain = new URL(url).hostname; } catch(_) {}
      return `<div class="link-card">
        <div class="link-card-icon">\ud83d\udd17</div>
        <div class="link-card-info">
          <div class="link-card-domain">${domain}</div>
          <a href="${url}" target="_blank" class="link-card-url">${url}</a>
          <div class="link-card-stats">
            <span>\u26a1 ${d.ec} effects</span>
            <span>\ud83d\uddbc\ufe0f ${d.ac} images</span>
            <span>${fmtDate(new Date(d.last))}</span>
          </div>
        </div>
      </div>`;
    }).join('');
  } catch(e) { el.innerHTML = '<div class="empty-state">Failed to load links.</div>'; }
}

async function loadRecentActivity() {
  const el = document.getElementById('activity-list');
  try {
    const res = await fetch(`${API}/api/history`, {headers: authHeaders()});
    const data = await res.json();
    const items = ((data.success && data.data) ? data.data : []).slice(0, 8);
    if (!items.length) { el.innerHTML = '<div class="empty-state">No recent activity.</div>'; return; }
    el.innerHTML = items.map(h => {
      let domain = ''; try { domain = new URL(h.page_url || h.title).hostname; } catch(_) { domain = h.title; }
      return `<div class="activity-item">
        <div class="activity-icon">${h.icon||'\u26a1'}</div>
        <div class="activity-info">
          <div class="activity-text">${h.icon||''} ${h.type} on ${domain}</div>
          <div class="activity-time">${fmtDate(h.created_at)}</div>
        </div>
      </div>`;
    }).join('');
  } catch(e) { el.innerHTML = '<div class="empty-state">No activity yet.</div>'; }
}

function updateOverviewStats() {
  document.getElementById('sc-effects-num').textContent = cachedEffects.length;
  document.getElementById('sc-images-num').textContent = cachedAnnotations.length;
  document.getElementById('sc-summaries-num').textContent = cachedSummaries.length;
  document.getElementById('sc-total-num').textContent = cachedEffects.length + cachedAnnotations.length + cachedSummaries.length;
  document.getElementById('cnt-overview').textContent = cachedEffects.length + cachedAnnotations.length + cachedSummaries.length;
}

/* ===== SEARCH ===== */
function handleSearch(e) {
  const q = e.target.value.toLowerCase().trim();
  const active = document.querySelector('.dash-tab-pane.active');
  if (!active) return;
  const id = active.id;
  if (id === 'dash-tab-effects') renderEffectsList(q);
  else if (id === 'dash-tab-images') renderImages(q);
  else if (id === 'dash-tab-summaries') renderSummaries(q);
  else if (id === 'dash-tab-history') renderHistory(q);
}

/* ===== IMAGE VIEWER with prev/next ===== */
let currentViewerSrc = '';
let currentViewerIdx = -1;

window.openImageViewerAt = function(idx) {
  const list = window._imageList || [];
  if (idx < 0 || idx >= list.length) return;
  currentViewerIdx = idx;
  currentViewerSrc = list[idx].src;
  document.getElementById('image-viewer-img').src = list[idx].src;
  document.getElementById('image-viewer-caption').innerHTML = list[idx].caption ? `\ud83d\udcdd "${list[idx].caption}"` : '';
  document.getElementById('img-counter').textContent = `${idx+1} / ${list.length}`;
  document.getElementById('image-viewer-modal').classList.add('active');
};

function openImageViewer(src, caption) {
  const list = window._imageList || [];
  const idx = list.findIndex(i => i.src === src);
  if (idx >= 0) { openImageViewerAt(idx); return; }
  currentViewerSrc = src;
  currentViewerIdx = -1;
  document.getElementById('image-viewer-img').src = src;
  document.getElementById('image-viewer-caption').innerHTML = caption ? `\ud83d\udcdd "${caption}"` : '';
  document.getElementById('img-counter').textContent = '';
  document.getElementById('image-viewer-modal').classList.add('active');
}

function navigateImage(dir) {
  const list = window._imageList || [];
  if (!list.length || currentViewerIdx < 0) return;
  let next = currentViewerIdx + dir;
  if (next < 0) next = list.length - 1;
  if (next >= list.length) next = 0;
  openImageViewerAt(next);
}

function closeImageViewer() {
  document.getElementById('image-viewer-modal')?.classList.remove('active');
}
function downloadCurrentImage() {
  if (currentViewerSrc) downloadImage(currentViewerSrc);
}
window.downloadImage = async function(url) {
  try {
    showToast('Downloading image\u2026');
    const res = await fetch(url, {mode:'cors'});
    const blob = await res.blob();
    const ext = blob.type.split('/')[1] || 'png';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `neuralbrowse-image-${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Image downloaded! \ud83d\udce5', 'success');
  } catch(e) {
    window.open(url, '_blank');
    showToast('Opened in new tab (CORS blocked direct download)', 'success');
  }
};

/* ===== RAG QUERY (uses /api/rag/query) ===== */
async function submitRAGQuery() {
  const input = document.getElementById('rag-input');
  const results = document.getElementById('rag-results');
  const query = input?.value.trim();
  if (!query) return;
  results.innerHTML = '<div class="rag-loading">\ud83e\udd16 Searching documents\u2026</div>';
  try {
    const res = await fetch(`${API}/api/rag/query`, {
      method:'POST',
      headers: authHeaders(),
      body: JSON.stringify({query})
    });
    const data = await res.json();
    if (data.success) {
      let html = '';
      if (data.answer) {
        html += `<div class="rag-result"><div class="rag-result-answer">${data.answer}</div><div class="rag-result-meta">`;
        if (data.sources && data.sources.length) {
          html += data.sources.map(s => `<span class="rag-result-source">\ud83d\udcc4 ${s.title} (${Math.round(s.relevance*100)}%)</span>`).join(' ');
        }
        if (data.confidence) html += `<span class="rag-result-confidence">\u2705 Confidence: ${Math.round(data.confidence*100)}%</span>`;
        html += '</div></div>';
      }
      // Show extracted fields if present
      if (data.fields && Object.keys(data.fields).length > 0) {
        showExtractedFields(data.fields);
      }
      results.innerHTML = html || '<div class="rag-empty">No relevant answer found.</div>';
    } else {
      results.innerHTML = `<div class="rag-empty">${data.error || 'Query failed.'}</div>`;
    }
  } catch(e) {
    results.innerHTML = `<div class="rag-empty">Error: ${e.message}</div>`;
  }
}

/* ===== RAG UPLOAD ===== */
async function uploadRAGDocument() {
  const title = document.getElementById('rag-doc-title')?.value.trim() || 'Untitled';
  const content = document.getElementById('rag-doc-content')?.value.trim();
  if (!content) { showToast('Please paste document content first', 'error'); return; }
  const btn = document.getElementById('rag-upload-btn');
  btn.disabled = true; btn.textContent = 'Uploading\u2026';
  try {
    const res = await fetch(`${API}/api/rag/upload`, {
      method:'POST',
      headers: authHeaders(),
      body: JSON.stringify({title, content, document_type: 'personal', tags: ['uploaded']})
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Document "${title}" uploaded! Fields extracted.`, 'success');
      document.getElementById('rag-doc-title').value = '';
      document.getElementById('rag-doc-content').value = '';
      if (data.extracted_fields) showExtractedFields(data.extracted_fields);
      loadRAGFields();
    } else {
      showToast(data.error || 'Upload failed', 'error');
    }
  } catch(e) { showToast(`Upload error: ${e.message}`, 'error'); }
  finally { btn.disabled = false; btn.textContent = 'Upload & Extract'; }
}

function handleFileUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    document.getElementById('rag-doc-content').value = ev.target.result;
    document.getElementById('rag-doc-title').value = file.name.replace(/\.[^.]+$/, '');
    showToast(`File "${file.name}" loaded. Click "Upload & Extract" to process.`, 'success');
  };
  reader.readAsText(file);
}

function showExtractedFields(fields) {
  const section = document.getElementById('rag-fields-section');
  const list = document.getElementById('rag-fields-list');
  if (!section || !list || !Object.keys(fields).length) return;
  section.style.display = '';
  list.innerHTML = Object.entries(fields).map(([k, v]) => {
    const val = typeof v === 'object' ? v.value : v;
    return `<div class="rag-field-item"><div class="rag-field-name">${k}</div><div class="rag-field-value">${val || '—'}</div></div>`;
  }).join('');
}

async function loadRAGFields() {
  try {
    const res = await fetch(`${API}/api/rag/fields`, {headers: authHeaders()});
    const data = await res.json();
    if (data.success && data.fields && Object.keys(data.fields).length) {
      showExtractedFields(data.fields);
    }
    // Render saved documents list
    if (data.success && data.documents && data.documents.length) {
      const el = document.getElementById('rag-docs-list');
      const cntEl = document.getElementById('cnt-docs');
      if (cntEl) cntEl.textContent = data.documents.length;
      if (el) {
        el.innerHTML = data.documents.map(d => {
          const typeIcons = {personal:'\ud83d\udcbc', resume:'\ud83d\udcc4', general:'\ud83d\udcd3'};
          return `<div class="link-card">
            <div class="link-card-icon">${typeIcons[d.type] || '\ud83d\udcc4'}</div>
            <div class="link-card-info">
              <div class="link-card-domain">${d.title}</div>
              <div class="link-card-stats">
                <span>\ud83c\udff7\ufe0f ${d.type}</span>
                <span>${fmtDate(d.created_at)}</span>
              </div>
            </div>
          </div>`;
        }).join('');
      }
    }
  } catch(e) { /* silent */ }
}

/* ===== SNAPSHOTS (Saved Web Pages) ===== */
async function loadSnapshots() {
  const el = document.getElementById('snapshots-list');
  try {
    // Build snapshots from effects data (each unique page_url is a snapshot)
    const res = await fetch(`${API}/api/user/effects`, {headers: authHeaders()});
    if (res.status === 401) return;
    const data = await res.json();
    const effects = data.data || [];

    // Group by page_url — each is a "saved web page"
    const pages = new Map();
    effects.forEach(e => {
      if (!pages.has(e.page_url)) {
        pages.set(e.page_url, {
          url: e.page_url,
          effectCount: 0,
          lastDate: e.created_at,
          effect_id: e.effect_id
        });
      }
      const p = pages.get(e.page_url);
      p.effectCount++;
      if (e.created_at > p.lastDate) p.lastDate = e.created_at;
    });

    const sorted = Array.from(pages.values()).sort((a, b) => new Date(b.lastDate) - new Date(a.lastDate));
    const cntEl = document.getElementById('cnt-snapshots');
    if (cntEl) cntEl.textContent = sorted.length;
    document.getElementById('snapshots-count').textContent = `${sorted.length} snapshots`;

    if (!sorted.length) { el.innerHTML = '<div class="empty-state">No saved web pages yet. Browse with the extension to capture pages.</div>'; return; }

    el.innerHTML = sorted.map(p => {
      let domain = ''; try { domain = new URL(p.url).hostname; } catch(_) { domain = p.url; }
      const snapshotUrl = `${API}/api/page-snapshot?page_url=${encodeURIComponent(p.url)}&token=${token}`;
      return `<div class="snapshot-card">
        <div class="snapshot-card-header">
          <span class="snapshot-icon">\ud83c\udf10</span>
          <div class="snapshot-info">
            <div class="snapshot-domain">${domain}</div>
            <a href="${p.url}" target="_blank" class="snapshot-url">${p.url}</a>
          </div>
        </div>
        <div class="snapshot-card-meta">
          <span>\u26a1 ${p.effectCount} effects</span>
          <span>${fmtDate(p.lastDate)}</span>
        </div>
        <div class="snapshot-card-actions">
          <button class="img-action-btn" onclick="window.open('${snapshotUrl}','_blank')">\ud83d\ude80 View Snapshot</button>
          <button class="img-action-btn" onclick="window.open('${p.url}','_blank')">\ud83d\udd17 Open Page</button>
        </div>
      </div>`;
    }).join('');
  } catch(e) { el.innerHTML = '<div class="empty-state">Failed to load snapshots.</div>'; }
}

/* ===== PDF EXPORT ===== */
async function exportPDF() {
  const btn = document.getElementById('btn-export-pdf');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span>\u23f3</span> Generating\u2026'; }
  showToast('Generating PDF report\u2026');
  try {
    const res = await fetch(`${API}/api/export/pdf`, {method:'GET', headers:{'Authorization':`Bearer ${token}`}});
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail||e.error||'Export failed'); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `neuralbrowse-${new Date().toISOString().slice(0,10)}.pdf`;
    a.click(); URL.revokeObjectURL(url);
    showToast('PDF downloaded! \ud83d\udcc4', 'success');
  } catch(e) { showToast(`Export failed: ${e.message}`, 'error'); }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = '<span>\ud83d\udcc4</span> Export PDF'; } }
}

/* ===== UTILS ===== */
function fmtDate(iso) {
  if (!iso) return '';
  const d = (iso instanceof Date) ? iso : new Date(iso);
  return d.toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
}

let toastTimer;
function showToast(msg, type = '') {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = `toast show${type ? ' '+type : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3800);
}

/* Feature cards animation */
const obs = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.style.animationDelay = `${e.target.dataset.delay||0}ms`;
      e.target.style.animationPlayState = 'running';
      obs.unobserve(e.target);
    }
  });
}, {threshold: 0.1});
document.querySelectorAll('.feature-card').forEach(c => { c.style.animationPlayState = 'paused'; obs.observe(c); });
