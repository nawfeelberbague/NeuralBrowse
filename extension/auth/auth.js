// Authentication script for AI Assistant
class AuthManager {
  constructor() {
    this.initializeEventListeners();
    this.checkExistingSession();
  }

  initializeEventListeners() {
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
        // Verify token is still valid
        const response = await this.apiCall('/api/users/verify', 'GET', null, token);
        if (response.success) {
          // User is logged in, redirect to main popup
          chrome.runtime.sendMessage({ type: 'AUTH_SUCCESS', token });
          window.close();
        } else {
          // Token invalid, clear it
          await this.clearStoredData('authToken');
          await this.clearStoredData('user');
        }
      }
    } catch (error) {
      console.log('No existing session found');
    }
  }

  showLoginForm() {
    document.getElementById('loginForm').classList.remove('hidden');
    document.getElementById('registerForm').classList.add('hidden');
    this.clearMessages();
  }

  showRegisterForm() {
    document.getElementById('registerForm').classList.remove('hidden');
    document.getElementById('loginForm').classList.add('hidden');
    this.clearMessages();
  }

  clearMessages() {
    document.querySelectorAll('.error, .success').forEach(el => {
      el.classList.add('hidden');
      el.textContent = '';
    });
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
        
        // Send message immediately
        chrome.runtime.sendMessage({ 
          type: 'AUTH_SUCCESS', 
          token: response.token,
          user: response.user 
        });
        
        this.showSuccess('loginSuccess', 'Login successful! Redirecting...');
        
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
        
        // Send message immediately
        chrome.runtime.sendMessage({ 
          type: 'AUTH_SUCCESS', 
          token: response.token,
          user: response.user 
        });
        
        this.showSuccess('registerSuccess', 'Registration successful! Redirecting...');
        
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

  async getStoredData(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve(result[key]);
      });
    });
  }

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

  showError(elementId, message) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.classList.remove('hidden');
  }

  showSuccess(elementId, message) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.classList.remove('hidden');
  }

  showLoading(show) {
    const loading = document.getElementById('loading');
    loading.style.display = show ? 'block' : 'none';
  }
}

// Initialize auth manager
document.addEventListener('DOMContentLoaded', () => {
  new AuthManager();
});
