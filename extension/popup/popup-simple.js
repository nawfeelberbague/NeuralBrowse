// NeuralBrowse Popup — popup-simple.js
// Handles: auth, tab switching, action buttons, RAG tab (query + upload + docs)

const API = 'http://localhost:8001';

// ─────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────
function store(key) {
  return new Promise(res => chrome.storage.local.get([key], r => res(r[key])));
}
function storeSet(obj) {
  return new Promise(res => chrome.storage.local.set(obj, res));
}
function storeClear(key) {
  return new Promise(res => chrome.storage.local.remove(key, res));
}

let _toastTimer;
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'show' + (type ? ' ' + type : '');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.className = ''; }, 2800);
}

async function apiBg(path, method = 'GET', body = null) {
  const token = await store('authToken');
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({
      type: 'API_REQUEST',
      data: { url: path, method, body, token }
    }, resolve);
  });
}

// ─────────────────────────────────────────
// Auth
// ─────────────────────────────────────────
async function isLoggedIn() {
  const token = await store('authToken');
  // user object is optional — token alone is enough to show the app
  return !!token;
}

function showAuth() {
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('mainApp').style.display    = 'none';
  
  // Reset UI back to actions state (not loader state)
  document.getElementById('waitingMsg').style.display = 'none';
  document.getElementById('authActions').style.display = 'flex';

  // Silent auto-connect is disabled to prevent unintended automatic login.
  // The user must now explicitly click "Sync" or "Sign In".
}

async function autoConnect() {
  // If user manually logged out, don't auto-relog until they click 'Connect'
  const isManualLogout = await store('manualLogout');
  if (isManualLogout) return;

  const found = await tryGrabTokenFromTabs();
  if (found) {
    toast('🚀 Connected to existing session!', 'success');
  }
}

async function tryGrabTokenFromTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    const dashboardTabs = tabs.filter(t => 
      t.url && (
        t.url.includes(':8001') || 
        t.url.includes('localhost') ||
        t.url.includes('127.0.0.1')
      )
    );

    if (dashboardTabs.length === 0) return false;

    for (const tab of dashboardTabs) {
      if (!tab.id) continue;
      try {
        // Send a ping to our authBridge content script on the dashboard
        const response = await new Promise((resolve) => {
          chrome.tabs.sendMessage(tab.id, { type: 'PING_AUTH' }, (resp) => {
            if (chrome.runtime.lastError) resolve(null);
            else resolve(resp);
          });
        });

        if (response && response.token) {
          await storeSet({ authToken: response.token, user: response.user });
          showApp();
          initApp();
          return true;
        }
        
        // Fallback to executeScript if bridge didn't respond (old behavior)
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            try {
              const t = localStorage.getItem('nb_token');
              const u = localStorage.getItem('nb_user');
              if (!t) return null;
              return { token: t, user: u ? JSON.parse(u) : null };
            } catch(e) { return null; }
          }
        });

        if (result && result.token) {
          await storeSet({ authToken: result.token, user: result.user });
          showApp();
          initApp();
          return true;
        }
      } catch (e) {
        console.warn('Tab sync failed:', tab.url);
      }
    }
  } catch (err) {
    console.error('Auto-sync failed:', err);
  }
  return false;
}

function showApp() {
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('mainApp').style.display    = 'flex';
  updateUserInfo();
}

async function handleDirectLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  if (!email || !password) {
    toast('Please enter both email and password', 'error');
    return;
  }

  const btn = document.getElementById('directLoginBtn');
  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = 'Authenticating...';

  try {
    const res = await fetch(`${API}/api/users/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.detail || data.error || 'Login failed');
    }

    // Success!
    await storeSet({ 
      authToken: data.token, 
      user: data.user,
      manualLogout: false 
    });
    
    toast('Welcome back! 🎉', 'success');
    showApp();
    initApp();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = 'Sign In';
  }
}

async function updateUserInfo() {
  const user = await store('user');
  if (user && user.email) {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.innerHTML = `↩ ${user.email.split('@')[0]} (Log out)`;
    }
  }
}

async function openAuthPage() {
  // Clear manual logout flag since user is explicitly asking to connect
  await storeSet({ manualLogout: false });

  // Try one last time to sync from tabs
  const found = await tryGrabTokenFromTabs();
  if (found) return;

  // Show loader
  const waitMsg = document.getElementById('waitingMsg');
  const authActions = document.getElementById('authActions');
  if (waitMsg) waitMsg.style.display = 'flex';
  if (authActions) authActions.style.display = 'none';
  const loaderTxt = document.querySelector('.loader-text');
  if (loaderTxt) loaderTxt.textContent = 'Opening dashboard…';

  const API_URL = API || 'http://localhost:8001';
  const extId = chrome.runtime.id;
  
  // Check if any tab with 8001 is open
  const allTabs = await chrome.tabs.query({});
  const existing = allTabs.find(t => t.url && t.url.includes('8001'));
  
  if (existing) {
    await chrome.tabs.update(existing.id, { 
      url: `${API_URL}?ext=1&extId=${encodeURIComponent(extId)}`,
      active: true 
    });
  } else {
    await chrome.tabs.create({ url: `${API_URL}?ext=1&extId=${encodeURIComponent(extId)}` });
  }
  
  pollAuth();
}

async function fetchStatsFromBackend() {
  try {
    const resp = await apiBg('/api/user/statistics', 'GET');
    if (resp && resp.success && resp.data) {
      await storeSet({ statistics: resp.data });
      loadStats();
    }
  } catch (e) {
    console.warn('Could not fetch stats from backend');
  }
}

function pollAuth() {
  let n = 0;
  const iv = setInterval(async () => {
    if (++n > 60) {
      clearInterval(iv);
      showAuth();
      return;
    }
    
    if (await isLoggedIn()) {
      clearInterval(iv);
      showApp();
      initApp();
    }
  }, 1000);
}

// ─────────────────────────────────────────
// Storage change listener — instant trigger when auth.html stores the token
// ─────────────────────────────────────────
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.authToken && changes.authToken.newValue) {
    // Token just appeared in storage — show the app immediately
    const waitMsg = document.getElementById('waitingMsg');
    if (waitMsg) waitMsg.style.display = 'none';
    showApp();
    initApp();
  }
});

// Listen for AUTH_SUCCESS pushed from background (web dashboard notified it)
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'AUTH_SUCCESS' && msg.token) {
    // Background already stored the token; just show the app
    const waitMsg = document.getElementById('waitingMsg');
    if (waitMsg) waitMsg.style.display = 'none';
    showApp();
    initApp();
  }
});

// ─────────────────────────────────────────
// Tab switching
// ─────────────────────────────────────────
function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + name));
  if (name === 'rag') loadDocs();
}

// ─────────────────────────────────────────
// Connection check
// ─────────────────────────────────────────
async function checkConn() {
  const dot = document.getElementById('statusDot');
  try {
    const r = await fetch(`${API}/`);
    dot.className = 'status-dot ' + (r.ok ? 'connected' : 'disconnected');
  } catch { dot.className = 'status-dot disconnected'; }
}

// ─────────────────────────────────────────
// Stats
// ─────────────────────────────────────────
async function loadStats() {
  const s = (await store('statistics')) || {};
  document.getElementById('summaryCount').textContent    = s.summaries    || 0;
  document.getElementById('highlightCount').textContent  = s.highlights   || 0;
  document.getElementById('annotationCount').textContent = s.annotations  || 0;
  document.getElementById('translationCount').textContent= s.translations || 0;
}

// ─────────────────────────────────────────
// Quick Actions
// ─────────────────────────────────────────
async function execAction(action) {
  const token = await store('authToken');
  if (!token) { toast('Please log in first', 'error'); return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { type: 'EXECUTE_TASK', data: { action, userToken: token } });
  window.close();
}

async function execCustom() {
  const prompt = document.getElementById('customPrompt').value.trim();
  if (!prompt) return;
  const token = await store('authToken');
  if (!token) { toast('Please log in first', 'error'); return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, {
    type: 'EXECUTE_TASK_WITH_SELECTION',
    action: 'custom_prompt',
    content: prompt,
    userToken: token
  });
  toast('Running custom prompt...', 'info');
}

async function togglePanel() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_SIDE_PANEL' });
}

async function logout() {
  await storeSet({ manualLogout: true }); // Prevent auto-relog
  await storeClear('authToken');
  await storeClear('user');
  showAuth();
}

// ─────────────────────────────────────────
// RAG — Query
// ─────────────────────────────────────────
async function ragQuery() {
  const query = document.getElementById('rag-query').value.trim();
  if (!query) { toast('Enter a query first', 'error'); return; }

  const btn = document.getElementById('rag-submit');
  btn.innerHTML = '<span class="spinner"></span>';
  btn.disabled = true;

  try {
    const resp = await apiBg('/api/rag/query', 'POST', { query });
    renderRAGResult(resp, query);
  } catch (e) {
    toast('Query failed', 'error');
  } finally {
    btn.textContent = 'Ask';
    btn.disabled = false;
  }
}

function renderRAGResult(resp, query) {
  const box = document.getElementById('rag-results');
  if (!resp || !resp.success || !resp.answer) {
    box.innerHTML = '<p class="rag-empty">No relevant information found. Try uploading more documents.</p>';
    return;
  }
  const conf = resp.confidence || 0;
  const cls  = conf >= 0.8 ? '' : conf >= 0.6 ? 'med' : 'low';
  const srcs = (resp.sources || []).map(s =>
    `<div class="rag-src">📄 ${s.title || 'Untitled'} — ${s.type || s.document_type || ''}
      ${s.relevance !== undefined ? `(${Math.round(s.relevance*100)}%)` : ''}
    </div>`
  ).join('');

  box.innerHTML = `
    <div class="rag-result-card">
      <div class="rag-q">Q: ${query}</div>
      <div class="rag-answer">${resp.answer}</div>
      <span class="rag-conf ${cls}">${Math.round(conf*100)}% confidence</span>
      ${srcs ? `<div class="rag-sources" style="margin-top:6px">${srcs}</div>` : ''}
    </div>`;
}

// ─────────────────────────────────────────
// RAG — Upload Document
// ─────────────────────────────────────────
function setupFileInput() {
  document.getElementById('file-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      document.getElementById('doc-content').value = ev.target.result;
      if (!document.getElementById('doc-title').value) {
        document.getElementById('doc-title').value = file.name.replace(/\.[^.]+$/, '');
      }
      toast('File loaded', 'success');
    };
    reader.readAsText(file);
  });
}

async function uploadDoc() {
  const title   = document.getElementById('doc-title').value.trim();
  const content = document.getElementById('doc-content').value.trim();
  if (!title || !content) { toast('Title and content required', 'error'); return; }

  const btn = document.getElementById('upload-btn');
  btn.innerHTML = '<span class="spinner"></span> Uploading…';
  btn.disabled = true;

  try {
    const resp = await apiBg('/api/rag/upload', 'POST', {
      title,
      content,
      document_type: 'general',
      tags: []
    });

    if (resp && resp.success) {
      toast('Document uploaded!', 'success');
      document.getElementById('doc-title').value   = '';
      document.getElementById('doc-content').value = '';
      if (resp.extracted_fields && Object.keys(resp.extracted_fields).length) {
        renderExtractedFields(resp.extracted_fields);
      }
      await loadDocs();
    } else {
      toast(resp?.error || 'Upload failed', 'error');
    }
  } catch (e) {
    toast('Upload error', 'error');
  } finally {
    btn.textContent = 'Upload & Extract';
    btn.disabled = false;
  }
}

function renderExtractedFields(fields) {
  const sec  = document.getElementById('fields-section');
  const body = document.getElementById('fields-body');
  const rows = Object.entries(fields)
    .filter(([, v]) => v)
    .map(([k, v]) => `
      <div class="field-row">
        <span class="field-key">${k.replace(/_/g,' ')}</span>
        <span class="field-val" title="${v}">${v}</span>
      </div>`)
    .join('');
  body.innerHTML = rows || '<p class="rag-empty">No fields extracted.</p>';
  sec.style.display = 'block';
}

// ─────────────────────────────────────────
// RAG — Saved Documents list
// ─────────────────────────────────────────
async function loadDocs() {
  const resp = await apiBg('/api/user/documents', 'GET');
  const list = document.getElementById('docs-list');

  const docs = resp?.data || [];
  if (!docs.length) {
    list.innerHTML = '<p class="rag-empty">No documents uploaded yet.</p>';
    return;
  }
  list.innerHTML = docs.map(d => `
    <div class="doc-item" id="doc-${d.document_id}">
      <div>
        <div class="doc-title">${d.title}</div>
        <div class="doc-type">${d.document_type} · ${new Date(d.created_at).toLocaleDateString()}</div>
      </div>
      <button class="doc-del" data-id="${d.document_id}" title="Delete">✕</button>
    </div>`).join('');

  list.querySelectorAll('.doc-del').forEach(btn => {
    btn.addEventListener('click', () => deleteDoc(btn.dataset.id));
  });
}

async function deleteDoc(id) {
  const resp = await apiBg(`/api/user/documents/${id}`, 'DELETE');
  if (resp?.success) {
    document.getElementById('doc-' + id)?.remove();
    if (!document.querySelector('.doc-item')) {
      document.getElementById('docs-list').innerHTML = '<p class="rag-empty">No documents uploaded yet.</p>';
    }
    toast('Document deleted', 'success');
  } else {
    toast('Delete failed', 'error');
  }
}

// ─────────────────────────────────────────
// Save language setting
// ─────────────────────────────────────────
async function saveLang(val) {
  const s = (await store('settings')) || {};
  s.defaultLanguage = val;
  await storeSet({ settings: s });
  toast('Language saved', 'success');
}

async function loadSettings() {
  const s = (await store('settings')) || {};
  if (s.defaultLanguage) document.getElementById('languageSelect').value = s.defaultLanguage;
}

// ─────────────────────────────────────────
// Init
// ─────────────────────────────────────────
function initApp() {
  checkConn();
  loadStats();
  loadSettings();
  fetchStatsFromBackend(); // Get fresh data from account

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Auth
  document.getElementById('logoutBtn').addEventListener('click', logout);

  // Actions
  document.getElementById('summarizeBtn').addEventListener('click', () => execAction('summarize'));
  document.getElementById('explainBtn').addEventListener('click',   () => execAction('explain'));
  document.getElementById('translateBtn').addEventListener('click', () => execAction('translate'));
  document.getElementById('annotateBtn').addEventListener('click',  () => execAction('annotate'));
  document.getElementById('highlightBtn').addEventListener('click', () => execAction('highlight'));
  document.getElementById('savePdfBtn').addEventListener('click',   async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.runtime.sendMessage({ type: 'SAVE_AS_PDF', data: { pageUrl: tab.url } });
    toast('PDF export started…');
  });
  document.getElementById('executeBtn').addEventListener('click', execCustom);
  document.getElementById('customPrompt').addEventListener('keydown', e => {
    if (e.key === 'Enter') execCustom();
  });
  document.getElementById('togglePanelBtn').addEventListener('click', togglePanel);

  // RAG
  document.getElementById('rag-submit').addEventListener('click', ragQuery);
  document.getElementById('rag-query').addEventListener('keydown', e => {
    if (e.key === 'Enter') ragQuery();
  });
  document.getElementById('upload-btn').addEventListener('click', uploadDoc);
  setupFileInput();

  // Settings
  document.getElementById('languageSelect').addEventListener('change', e => saveLang(e.target.value));
}

// ─────────────────────────────────────────
// Boot
// ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('loginBtn').addEventListener('click', openAuthPage);
  document.getElementById('connectBtn').addEventListener('click', openAuthPage);
  document.getElementById('directLoginBtn').addEventListener('click', handleDirectLogin);

  if (await isLoggedIn()) {
    showApp();
    initApp();
  } else {
    // Ask background to resend any token it may already have stored
    // (covers the case where user logged in via web dashboard before opening the popup)
    chrome.runtime.sendMessage({ type: 'GET_STORED_DATA', key: 'authToken' }, async (resp) => {
      if (resp && resp.data) {
        // Token found in background storage — show the app directly
        showApp();
        initApp();
      } else {
        showAuth();
      }
    });
  }
});
