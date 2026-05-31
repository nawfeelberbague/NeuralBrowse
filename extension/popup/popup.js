// Popup script for AI Assistant
class PopupManager {
  constructor() {
    this.checkAuthentication();
  }

  async checkAuthentication() {
    try {
      // Wait a bit for storage to be ready
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const token = await this.getStoredData('authToken');
      const user = await this.getStoredData('user');
      
      console.log('Auth check - Token:', token ? 'exists' : 'missing', 'User:', user ? 'exists' : 'missing');
      
      if (!token || !user) {
        console.log('Missing token or user, showing auth screen');
        this.showAuthScreen();
        return;
      }
      
      // Verify token is still valid by checking backend
      try {
        const response = await fetch('http://localhost:8001/api/users/verify', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        
        if (response.ok) {
          console.log('Token verified, showing main app');
          this.showMainApp();
          this.initializeMainPopup();
        } else {
          console.log('Token rejected by backend, clearing and showing auth');
          // Token explicitly rejected (401/403) — clear it
          await this.clearStoredData('authToken');
          await this.clearStoredData('user');
          this.showAuthScreen();
        }
      } catch (error) {
        // Backend unreachable (network error) — use cached token rather than forcing re-auth
        console.log('Backend unreachable, using cached token:', error.message);
        this.showMainApp();
        this.initializeMainPopup();
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      this.showAuthScreen();
    }
  }

  showAuthScreen() {
    console.log('Showing auth screen');
    document.getElementById('authScreen').style.display = 'block';
    document.getElementById('mainApp').style.display = 'none';
    
    // Add login button listener
    document.getElementById('loginBtn').addEventListener('click', () => {
      this.openAuthPage();
    });

    // Debug: Check what's in storage
    this.debugStorage();
  }

  async debugStorage() {
    const token = await this.getStoredData('authToken');
    const user = await this.getStoredData('user');
    console.log('Debug storage - Token:', token, 'User:', user);
  }

  showMainApp() {
    document.getElementById('authScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
  }

  openAuthPage() {
    chrome.tabs.create({
      url: chrome.runtime.getURL('auth/auth.html')
    });
  }

  initializeMainPopup() {
    this.initializeEventListeners();
    this.loadSettings();
    this.checkConnection();
    this.loadStatistics();
    this.setupAuthListener();
  }

  setupAuthListener() {
    // Listen for authentication success from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      console.log('Popup received message:', request.type);
      if (request.type === 'AUTH_SUCCESS') {
        console.log('Handling auth success');
        this.handleAuthSuccess(request.token, request.user);
        sendResponse({ success: true });
      }
    });

    // Add logout button listener
    document.getElementById('logoutBtn').addEventListener('click', () => {
      this.handleLogout();
    });

    // Check auth status when popup opens
    this.checkAuthentication();
  }

  async handleAuthSuccess(token, user) {
    console.log('Handling auth success with token and user');
    await this.storeData('authToken', token);
    await this.storeData('user', user);
    
    // Wait a bit for storage to complete
    await new Promise(resolve => setTimeout(resolve, 200));
    
    // Verify storage worked
    const storedToken = await this.getStoredData('authToken');
    const storedUser = await this.getStoredData('user');
    console.log('Stored verification - Token:', storedToken ? 'exists' : 'missing', 'User:', storedUser ? 'exists' : 'missing');
    
    // Show main app
    this.showMainApp();
    this.initializeMainPopup();
  }

  async handleLogout() {
    await this.clearStoredData('authToken');
    await this.clearStoredData('user');
    this.showAuthScreen();
  }

  showError(message) {
    // Create error toast
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 10px;
      right: 10px;
      background: #dc3545;
      color: white;
      padding: 10px 15px;
      border-radius: 4px;
      font-size: 12px;
      z-index: 1000;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
      document.body.removeChild(toast);
    }, 3000);
  }

  initializeEventListeners() {
    // Quick action buttons
    document.getElementById('summarizeBtn').addEventListener('click', () => {
      this.executeAction('summarize');
    });

    document.getElementById('explainBtn').addEventListener('click', () => {
      this.executeAction('explain');
    });

    document.getElementById('translateBtn').addEventListener('click', () => {
      this.executeAction('translate');
    });

    document.getElementById('toggleToolbarBtn').addEventListener('click', () => {
      this.toggleToolbar();
    });

    document.getElementById('togglePanelBtn').addEventListener('click', () => {
      this.toggleSidePanel();
    });

    document.getElementById('savePdfBtn').addEventListener('click', () => {
      this.saveAsPDF();
    });

    // Custom prompt
    document.getElementById('executeBtn').addEventListener('click', () => {
      const prompt = document.getElementById('customPrompt').value;
      if (prompt.trim()) {
        this.executeCustomPrompt(prompt);
      }
    });

    // Enter key for custom prompt
    document.getElementById('customPrompt').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const prompt = e.target.value;
        if (prompt.trim()) {
          this.executeCustomPrompt(prompt);
        }
      }
    });

    // Settings
    document.getElementById('languageSelect').addEventListener('change', (e) => {
      this.saveSetting('defaultLanguage', e.target.value);
    });

    document.getElementById('settingsBtn').addEventListener('click', () => {
      this.openSettings();
    });
  }

  async executeAction(action) {
    try {
      // Get user token
      const token = await this.getStoredData('authToken');
      if (!token) {
        this.showError('Please login to use this feature');
        return;
      }

      // Get current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // Send message to content script with token
      chrome.tabs.sendMessage(tab.id, {
        type: 'EXECUTE_TASK',
        data: {
          action: action,
          selectedText: '',
          pageUrl: tab.url,
          userToken: token
        }
      });

      // Close popup after action
      window.close();
    } catch (error) {
      console.error('Error executing action:', error);
      this.showError('Failed to execute action');
    }
  }

  async executeCustomPrompt(prompt) {
    try {
      // Get user token
      const token = await this.getStoredData('authToken');
      if (!token) {
        this.showError('Please login to use this feature');
        return;
      }

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      chrome.tabs.sendMessage(tab.id, {
        type: 'EXECUTE_TASK',
        data: {
          action: 'custom',
          content: prompt,
          pageUrl: tab.url,
          userToken: token
        }
      });

      window.close();
    } catch (error) {
      console.error('Error executing custom prompt:', error);
      this.showError('Error executing custom prompt');
    }
  }

  async saveAsPDF() {
    try {
      console.log('DEBUG: saveAsPDF called from popup');
      
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (tab && tab.url) {
        console.log('DEBUG: Sending PDF save request for tab:', tab.url);
        
        const response = await chrome.runtime.sendMessage({
          type: 'SAVE_AS_PDF',
          data: {
            pageUrl: tab.url
          }
        });
        
        if (response && response.success) {
          this.showMessage('PDF save initiated - check print dialog', 'success');
        } else {
          this.showMessage('Failed to save PDF', 'error');
        }
      } else {
        this.showMessage('No active tab found', 'error');
      }
    } catch (error) {
      console.error('Error in saveAsPDF:', error);
      this.showMessage('Error saving PDF', 'error');
    }
  }

  async toggleToolbar() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      chrome.tabs.sendMessage(tab.id, {
        type: 'TOGGLE_TOOLBAR'
      });
    } catch (error) {
      console.error('Error toggling toolbar:', error);
    }
  }

  async toggleSidePanel() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      chrome.tabs.sendMessage(tab.id, {
        type: 'TOGGLE_SIDE_PANEL'
      });
    } catch (error) {
      console.error('Error toggling side panel:', error);
    }
  }

  async checkConnection() {
    try {
      // Check if backend is reachable
      const response = await fetch('http://localhost:8001/');
      
      if (response.ok) {
        this.updateConnectionStatus(true);
      } else {
        this.updateConnectionStatus(false);
      }
    } catch (error) {
      this.updateConnectionStatus(false);
    }
  }

  updateConnectionStatus(connected) {
    const indicator = document.getElementById('statusIndicator');
    const text = document.getElementById('statusText');
    
    if (connected) {
      indicator.className = 'status-indicator connected';
      text.textContent = 'Connected to backend';
    } else {
      indicator.className = 'status-indicator disconnected';
      text.textContent = 'Backend disconnected';
    }
  }

  async loadStatistics() {
    try {
      // Get stored statistics
      const stats = await this.getStoredData('statistics') || {
        summaries: 0,
        highlights: 0,
        annotations: 0,
        translations: 0
      };

      document.getElementById('summaryCount').textContent = stats.summaries;
      document.getElementById('highlightCount').textContent = stats.highlights;
      document.getElementById('annotationCount').textContent = stats.annotations;
      document.getElementById('translationCount').textContent = stats.translations;
    } catch (error) {
      console.error('Error loading statistics:', error);
    }
  }

  async loadSettings() {
    try {
      const settings = await this.getStoredData('settings') || {};
      
      if (settings.defaultLanguage) {
        document.getElementById('languageSelect').value = settings.defaultLanguage;
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  }

  async saveSetting(key, value) {
    try {
      const settings = await this.getStoredData('settings') || {};
      settings[key] = value;
      await this.setStoredData({ settings });
    } catch (error) {
      console.error('Error saving setting:', error);
    }
  }

  async getStoredData(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve(result[key]);
      });
    });
  }

  async setStoredData(data) {
    return new Promise((resolve) => {
      chrome.storage.local.set(data, resolve);
    });
  }

  // Convenience wrapper: storeData(key, value) used by handleAuthSuccess
  async storeData(key, value) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, resolve);
    });
  }

  async clearStoredData(key) {
    return new Promise((resolve) => {
      chrome.storage.local.remove([key], resolve);
    });
  }

  async updateStatistics(type) {
    try {
      const stats = await this.getStoredData('statistics') || {
        summaries: 0,
        highlights: 0,
        annotations: 0,
        translations: 0
      };

      if (stats.hasOwnProperty(type)) {
        stats[type]++;
        await this.setStoredData({ statistics: stats });
        
        // Update UI
        const elementId = type + 'Count';
        const element = document.getElementById(elementId);
        if (element) {
          element.textContent = stats[type];
        }
      }
    } catch (error) {
      console.error('Error updating statistics:', error);
    }
  }

  showError(message) {
    // Create error notification
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
      position: fixed;
      top: 10px;
      right: 10px;
      background: #dc3545;
      color: white;
      padding: 8px 12px;
      border-radius: 4px;
      font-size: 12px;
      z-index: 1000;
    `;
    errorDiv.textContent = message;
    
    document.body.appendChild(errorDiv);
    
    setTimeout(() => {
      if (errorDiv.parentNode) {
        errorDiv.parentNode.removeChild(errorDiv);
      }
    }, 3000);
  }

  openSettings() {
    // Open settings page or show settings modal
    chrome.tabs.create({
      url: chrome.runtime.getURL('settings/settings.html')
    });
  }
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'STATISTICS_UPDATE') {
    const popupManager = window.popupManager;
    if (popupManager) {
      popupManager.updateStatistics(request.data.type);
    }
  }
});

// Initialize popup manager
document.addEventListener('DOMContentLoaded', () => {
  window.popupManager = new PopupManager();
});
