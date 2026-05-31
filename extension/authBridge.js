/**
 * NeuralBrowse Auth Bridge
 * This script runs ON the dashboard and pushes the session info to the extension.
 */
(function() {
  function syncAuth() {
    const token = localStorage.getItem('nb_token');
    const userStr = localStorage.getItem('nb_user');
    
    if (token) {
      console.log('[NeuralBrowse Bridge] Found session, syncing to extension...');
      let user = null;
      try { user = userStr ? JSON.parse(userStr) : null; } catch(e) {}
      
      chrome.runtime.sendMessage({
        type: 'AUTH_SUCCESS',
        token: token,
        user: user
      });
    }
  }

  // Sync on load
  syncAuth();

  // Also sync when localStorage changes (e.g. login/logout in this tab)
  window.addEventListener('storage', (e) => {
    if (e.key === 'nb_token' || e.key === 'nb_user') {
      syncAuth();
    }
  });

  // Listen for pings from the popup
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'PING_AUTH') {
      const token = localStorage.getItem('nb_token');
      const userStr = localStorage.getItem('nb_user');
      let user = null;
      try { user = userStr ? JSON.parse(userStr) : null; } catch(e) {}
      sendResponse({ token, user });
    }
  });
})();
