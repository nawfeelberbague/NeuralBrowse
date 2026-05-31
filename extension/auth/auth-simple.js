// Simplified Authentication script for AI Assistant
class AuthManager {
  constructor() {
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.checkExistingSession();
  }

  setupEventListeners() {
    // Login form
    document.getElementById('loginBtn').addEventListener('click', () => this.handleLogin());
    document.getElementById('showRegister').addEventListener('click', () => this.showRegisterForm());

    // Register form
    document.getElementById('registerBtn').addEventListener('click', () => this.handleRegister());
    document.getElementById('showLogin').addEventListener('click', () => this.showLoginForm());

    // Enter key support
    ['loginEmail', 'loginPassword'].forEach(id => {
      document.getElementById(id).addEventListener('keypress', (e) => {
        if (e.key === 'Enter') this.handleLogin();
      });
    });

    ['registerEmail', 'registerPassword', 'confirmPassword'].forEach(id => {
      document.getElementById(id).addEventListener('keypress', (e) => {
        if (e.key === 'Enter') this.handleRegister();
      });
    });
  }

  async checkExistingSession() {
    try {
      const token = await this.getStoredData('authToken');
      if (token) {
        // User already logged in, close this tab
        window.close();
      }
    } catch (error) {
      console.log('No existing session found');
    }
  }

  async handleLogin() {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    if (!email || !password) {
      this.showError('loginError', 'Please fill in all fields');
      return;
    }

    this.showLoading(true);
    this.clearMessages();

    try {
      const response = await this.apiCall('/api/users/login', 'POST', {
        email: email,
        password: password
      });

      if (response.success) {
        await this.storeData('authToken', response.token);
        await this.storeData('user', response.user);
        
        // Notify popup
        chrome.runtime.sendMessage({ 
          type: 'AUTH_SUCCESS', 
          token: response.token,
          user: response.user 
        });
        
        this.showSuccess('loginSuccess', 'Login successful! Closing...');
        
        setTimeout(() => {
          window.close();
        }, 1000);
      } else {
        this.showError('loginError', response.error || 'Login failed');
      }
    } catch (error) {
      this.showError('loginError', 'Network error. Please try again.');
    } finally {
      this.showLoading(false);
    }
  }

  async handleRegister() {
    const email = document.getElementById('registerEmail').value.trim();
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (!email || !password || !confirmPassword) {
      this.showError('registerError', 'Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      this.showError('registerError', 'Passwords do not match');
      return;
    }

    if (password.length < 6) {
      this.showError('registerError', 'Password must be at least 6 characters');
      return;
    }

    this.showLoading(true);
    this.clearMessages();

    try {
      const response = await this.apiCall('/api/users/register', 'POST', {
        email: email,
        password: password
      });

      if (response.success) {
        await this.storeData('authToken', response.token);
        await this.storeData('user', response.user);
        
        // Notify popup
        chrome.runtime.sendMessage({ 
          type: 'AUTH_SUCCESS', 
          token: response.token,
          user: response.user 
        });
        
        this.showSuccess('registerSuccess', 'Registration successful! Closing...');
        
        setTimeout(() => {
          window.close();
        }, 1000);
      } else {
        this.showError('registerError', response.error || 'Registration failed');
      }
    } catch (error) {
      this.showError('registerError', 'Network error. Please try again.');
    } finally {
      this.showLoading(false);
    }
  }

  showLoginForm() {
    document.getElementById('loginForm').style.display = 'block';
    document.getElementById('registerForm').style.display = 'none';
    this.clearMessages();
  }

  showRegisterForm() {
    document.getElementById('loginForm').style.display = 'none';
    document.getElementById('registerForm').style.display = 'block';
    this.clearMessages();
  }

  showLoading(show) {
    const loadingElements = document.querySelectorAll('.loading');
    loadingElements.forEach(el => {
      el.style.display = show ? 'block' : 'none';
    });
  }

  showSuccess(elementId, message) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.style.display = 'block';
    element.style.color = '#28a745';
  }

  showError(elementId, message) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.style.display = 'block';
    element.style.color = '#dc3545';
  }

  clearMessages() {
    ['loginError', 'loginSuccess', 'registerError', 'registerSuccess'].forEach(id => {
      const element = document.getElementById(id);
      if (element) {
        element.style.display = 'none';
      }
    });
  }

  async apiCall(endpoint, method = 'GET', data = null, token = null) {
    const url = `http://localhost:8001${endpoint}`;
    
    const options = {
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data && method !== 'GET') {
      options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.detail || 'Request failed');
    }

    return result;
  }

  // Storage helpers
  async getStoredData(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve(result[key]);
      });
    });
  }

  async storeData(key, value) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, () => {
        resolve();
      });
    });
  }
}

// Initialize auth
new AuthManager();
