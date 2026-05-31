class ProfileManager {
    constructor() {
        this.user = null;
        this.preferences = null;
        this.effects = [];
        this.init();
    }

    async init() {
        await this.loadUserInfo();
        await this.loadPreferences();
        await this.loadEffects();
    }

    async loadUserInfo() {
        try {
            const user = await this.getStoredData('user');
            const token = await this.getStoredData('authToken');
            
            if (user && token) {
                this.user = user;
                this.renderUserInfo();
            } else {
                this.showMessage('Please log in to view your profile', 'error');
                setTimeout(() => {
                    window.location.href = 'popup-auth.html';
                }, 2000);
            }
        } catch (error) {
            console.error('Error loading user info:', error);
            this.showMessage('Failed to load user information', 'error');
        }
    }

    renderUserInfo() {
        const userInfoContainer = document.getElementById('user-info');
        userInfoContainer.innerHTML = `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                <div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" value="${this.user.email}" readonly style="background: #f9fafb;">
                    </div>
                    <div class="form-group">
                        <label>Subscription Type</label>
                        <input type="text" value="${this.user.subscription_type || 'free'}" readonly style="background: #f9fafb;">
                    </div>
                </div>
                <div>
                    <div class="form-group">
                        <label>Member Since</label>
                        <input type="text" value="${new Date(this.user.created_at).toLocaleDateString()}" readonly style="background: #f9fafb;">
                    </div>
                    <div class="form-group">
                        <label>Last Login</label>
                        <input type="text" value="${this.user.last_login ? new Date(this.user.last_login).toLocaleDateString() : 'Never'}" readonly style="background: #f9fafb;">
                    </div>
                </div>
            </div>
        `;
    }

    async loadPreferences() {
        try {
            const token = await this.getStoredData('authToken');
            
            // Direct fetch from popup (no CSP restrictions)
            const response = await fetch('http://localhost:8001/api/user/preferences', {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    this.preferences = data.data;
                    this.renderPreferences();
                } else {
                    console.error('Failed to load preferences:', data.error);
                    this.showMessage('Failed to load preferences', 'error');
                }
            } else {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
        } catch (error) {
            console.error('Error loading preferences:', error);
            this.showMessage('Error loading preferences', 'error');
        }
    }

    renderPreferences() {
        if (!this.preferences) return;

        document.getElementById('highlight-color').value = this.preferences.highlight_color;
        document.getElementById('highlight-border-width').value = this.preferences.highlight_border_width;
        document.getElementById('colorize-color').value = this.preferences.colorize_color;
        document.getElementById('colorize-font-size').value = this.preferences.colorize_font_size;
        document.getElementById('colorize-font-weight').value = this.preferences.colorize_font_weight;
    }

    async loadEffects() {
        try {
            const token = await this.getStoredData('authToken');
            
            // Direct fetch from popup (no CSP restrictions)
            const response = await fetch('http://localhost:8001/api/user/effects', {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    this.effects = data.data;
                    this.renderEffects();
                } else {
                    console.error('Failed to load effects:', data.error);
                    this.showMessage('Failed to load saved effects', 'error');
                }
            } else {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
        } catch (error) {
            console.error('Error loading effects:', error);
            this.showMessage('Error loading saved effects', 'error');
        }
    }

    renderEffects() {
        const effectsContainer = document.getElementById('effects-container');
        
        if (this.effects.length === 0) {
            effectsContainer.innerHTML = `
                <div class="empty-state">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"></path>
                    </svg>
                    <h3>No Saved Effects</h3>
                    <p>Start using the AI Assistant to save your effects!</p>
                </div>
            `;
            return;
        }

        const effectsHTML = this.effects.map(effect => `
            <div class="effect-item">
                <div class="effect-info">
                    <h4>📄 ${this.extractDomain(effect.page_url)}</h4>
                    <p>${effect.effects.length} effects applied</p>
                </div>
                <div class="effect-meta">
                    <div class="effect-count">${effect.effects.length} effects</div>
                    <div class="effect-date">${new Date(effect.created_at).toLocaleDateString()}</div>
                </div>
            </div>
        `).join('');

        effectsContainer.innerHTML = `<div class="effects-list">${effectsHTML}</div>`;
    }

    extractDomain(url) {
        try {
            return new URL(url).hostname;
        } catch (error) {
            return url;
        }
    }

    async savePreferences() {
        try {
            const token = await this.getStoredData('authToken');
            
            const preferencesData = {
                highlight_color: document.getElementById('highlight-color').value,
                highlight_border_width: document.getElementById('highlight-border-width').value,
                colorize_color: document.getElementById('colorize-color').value,
                colorize_font_size: document.getElementById('colorize-font-size').value,
                colorize_font_weight: document.getElementById('colorize-font-weight').value
            };

            // Direct fetch from popup (no CSP restrictions)
            const response = await fetch('http://localhost:8001/api/user/preferences', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(preferencesData)
            });

            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    this.showMessage('Preferences saved successfully!', 'success');
                    this.preferences = preferencesData;
                } else {
                    console.error('Failed to save preferences:', data.error);
                    this.showMessage('Failed to save preferences', 'error');
                }
            } else {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
        } catch (error) {
            console.error('Error saving preferences:', error);
            this.showMessage('Error saving preferences', 'error');
        }
    }

    async resetPreferences() {
        const defaultPreferences = {
            highlight_color: '#ff6b35',
            highlight_border_width: '3px',
            colorize_color: '#e91e63',
            colorize_font_size: 'inherit',
            colorize_font_weight: 'bold'
        };

        // Reset form values
        document.getElementById('highlight-color').value = defaultPreferences.highlight_color;
        document.getElementById('highlight-border-width').value = defaultPreferences.highlight_border_width;
        document.getElementById('colorize-color').value = defaultPreferences.colorize_color;
        document.getElementById('colorize-font-size').value = defaultPreferences.colorize_font_size;
        document.getElementById('colorize-font-weight').value = defaultPreferences.colorize_font_weight;

        // Save defaults
        try {
            const token = await this.getStoredData('authToken');
            
            // Direct fetch from popup (no CSP restrictions)
            const response = await fetch('http://localhost:8001/api/user/preferences', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(defaultPreferences)
            });

            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    this.showMessage('Preferences reset to defaults!', 'success');
                    this.preferences = defaultPreferences;
                } else {
                    console.error('Failed to reset preferences:', data.error);
                    this.showMessage('Failed to reset preferences', 'error');
                }
            } else {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
        } catch (error) {
            console.error('Error resetting preferences:', error);
            this.showMessage('Error resetting preferences', 'error');
        }
    }

    showMessage(message, type = 'info') {
        const messageContainer = document.getElementById('message-container');
        const messageHTML = `
            <div class="${type}-message" style="margin-bottom: 15px;">
                ${message}
            </div>
        `;
        messageContainer.innerHTML = messageHTML;

        // Auto-hide after 5 seconds
        setTimeout(() => {
            messageContainer.innerHTML = '';
        }, 5000);
    }

    async getStoredData(key) {
        return new Promise((resolve) => {
            chrome.storage.local.get([key], (result) => {
                resolve(result[key]);
            });
        });
    }
}

// Global functions for button clicks
window.savePreferences = function() {
    if (window.profileManager) {
        window.profileManager.savePreferences();
    }
};

window.resetPreferences = function() {
    if (window.profileManager) {
        window.profileManager.resetPreferences();
    }
};

// Initialize profile manager when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.profileManager = new ProfileManager();
});
