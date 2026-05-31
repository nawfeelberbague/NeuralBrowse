// Background script for AI Web Assistant
class BackgroundService {
  constructor() {
    this.initializeEventListeners();
  }

  initializeEventListeners() {
    // Handle extension installation
    chrome.runtime.onInstalled.addListener(() => {
      this.createContextMenu();
    });

    // Handle context menu clicks
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      this.handleContextMenuClick(info, tab);
    });

    // Handle messages from content scripts
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // Keep message channel open for async response
    });

    // Handle messages from web pages (externally_connectable)
    chrome.runtime.onMessageExternal.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true;
    });
  }

  async handleContextMenuClick(info, tab) {
    try {
      const action = info.menuItemId;
      const selectedText = info.selectionText || '';
      const pageUrl = info.pageUrl;

      console.log('DEBUG: Context menu clicked:', action, selectedText);
      console.log('DEBUG: Page URL:', pageUrl);
      console.log('DEBUG: Tab ID:', tab.id);

      // Get user token
      const token = await this.getStoredData('authToken');
      console.log('DEBUG: Token exists:', !!token);
      
      if (!token) {
        console.error('DEBUG: No token found for context menu action');
        chrome.action.openPopup();
        return;
      }

      // Handle different context menu actions
      if (action === 'annotate-image') {
        // For image annotation, get image info and show annotation dialog
        chrome.tabs.sendMessage(tab.id, {
          type: 'ANNOTATE_IMAGE',
          pageUrl: pageUrl,
          userToken: token,
          imageUrl: info.srcUrl,
          imageAlt: info.altText || ''
        }, (response) => {
          console.log('DEBUG: Image annotation response:', response);
          if (chrome.runtime.lastError) {
            console.error('DEBUG: Chrome runtime error:', chrome.runtime.lastError);
          }
        });
      } else if (action === 'store-image') {
        // Silently store the image using background script API call
        const imageInfo = {
          page_url: pageUrl,
          image_url: info.srcUrl,
          image_alt: info.altText || '',
          annotation_text: '', // Empty text implies it's just a stored image
          tags: ['Stored']
        };
        
        console.log('DEBUG: Storing image silently:', imageInfo);
        
        const response = await this.saveImageAnnotation({
          ...imageInfo,
          userToken: token
        });
        
        // Notify the content script to display a tiny temporary toast
        chrome.tabs.sendMessage(tab.id, {
          type: 'SHOW_TOAST',
          message: response.success ? '✅ Image Stored!' : '❌ Failed to store image',
          toastType: response.success ? 'success' : 'error'
        });
        
      } else if (action === 'save-pdf') {
        // Handle PDF generation from context menu
        this.saveAsPDF({ pageUrl: pageUrl });
        
      } else if (action === 'summarize' && !info.selectionText) {
        // Page-level summarize (no text selection)
        chrome.tabs.sendMessage(tab.id, {
          type: 'EXECUTE_PAGE_TASK',
          action: 'summarize',
          pageUrl: pageUrl,
          userToken: token
        });

      } else {
        // For other context menu, use selection-based execution
        chrome.tabs.sendMessage(tab.id, {
          type: 'EXECUTE_TASK_WITH_SELECTION',
          action: action,
          pageUrl: pageUrl,
          userToken: token,
          selectedText: selectedText
        }, (response) => {
          console.log('DEBUG: Content script response:', response);
          if (chrome.runtime.lastError) {
            console.error('DEBUG: Chrome runtime error:', chrome.runtime.lastError);
          }
        });
      }
      
    } catch (error) {
      console.error('DEBUG: Error in handleContextMenuClick:', error);
      console.error('DEBUG: Error stack:', error.stack);
    }
  }

  async handleMessage(request, sender, sendResponse) {
    try {
      switch (request.type) {
        case 'API_REQUEST':
          // Pass the backend response directly — backend already returns { success, data }
          const response = await this.makeApiCall(request.data);
          sendResponse(response);
          break;

        case 'STORE_DATA':
          await this.storeData(request.data);
          sendResponse({ success: true });
          break;

        case 'SAVE_EFFECTS_TO_BACKEND':
          const saveResponse = await this.saveEffectsToBackend(request.data);
          sendResponse(saveResponse);
          break;

        case 'GET_USER_PREFERENCES':
          const prefResponse = await this.getUserPreferences(request.data);
          sendResponse(prefResponse);
          break;

        case 'SAVE_AS_PDF':
          const pdfResponse = await this.saveAsPDF(request.data);
          sendResponse(pdfResponse);
          break;

        case 'SAVE_IMAGE_ANNOTATION':
          const annotationResponse = await this.saveImageAnnotation(request.data);
          sendResponse(annotationResponse);
          break;

        case 'STORE_IMAGE':
          const storeResponse = await this.saveImageAnnotation(request.data);
          sendResponse(storeResponse);
          break;

        case 'GET_STORED_DATA':
          const data = await this.getStoredData(request.key);
          sendResponse({ success: true, data: data });
          break;

        case 'AUTH_SUCCESS':
          // Store auth data and forward to popup
          this.storeData({
            authToken: request.token,
            user: request.user
          }).then(() => {
            // Forward to popup
            chrome.runtime.sendMessage(request).catch(() => {
              // Popup might not be open, that's okay
            });
            sendResponse({ success: true });
          });
          break;

        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  }

  async makeApiCall(data) {
    try {
      // Accept token from multiple field names
      const token = data.token || data.userToken || await this.getStoredData('authToken');

      let url, body, method;

      // Distinguish between:
      //   A) Content-script task: has `action` field → always POST to /api/tasks
      //   B) Popup/automation call: has `endpoint` or an http-absolute `url` that IS the API path
      const hasAction = !!data.action;
      const explicitEndpoint = data.endpoint ||
        (data.url && (data.url.startsWith('/api') || data.url.startsWith('http://localhost')) ? data.url : null);

      if (!hasAction && explicitEndpoint) {
        // New popup / automation path: endpoint or absolute API URL
        url    = explicitEndpoint.startsWith('http') ? explicitEndpoint : `http://localhost:8001${explicitEndpoint}`;
        method = data.method || (data.body ? 'POST' : 'GET');
        body   = data.body || null;
      } else {
        // Content-script task path → /api/tasks
        url    = 'http://localhost:8001/api/tasks';
        method = 'POST';
        body   = {
          action:          data.action,
          content:         data.content  || '',
          url:             data.pageUrl  || data.url || '',
          context:         data.context  || {},
          userToken:       token,         // backend also reads it from body as fallback
          selectedText:    data.selectedText    || null,
          selectedElement: data.selectedElement || null
        };
      }

      const headers = { 'Authorization': `Bearer ${token}` };
      if (body) headers['Content-Type'] = 'application/json';

      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : null
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      console.error('API call failed:', error);
      throw error;
    }
  }

  async saveEffectsToBackend(effectsData) {
    try {
      console.log('DEBUG: saveEffectsToBackend called with data:', effectsData);
      
      // Validate required fields
      if (!effectsData.pageUrl) {
        console.error('DEBUG: Missing pageUrl in effectsData');
        return { success: false, error: 'Missing pageUrl' };
      }
      if (!effectsData.pageContent) {
        console.error('DEBUG: Missing pageContent in effectsData');
        return { success: false, error: 'Missing pageContent' };
      }
      
      console.log('DEBUG: Making API call to /api/save-effects');
      const response = await this.makeApiCall({
        endpoint: '/api/save-effects',
        body: effectsData
      });
      
      console.log('DEBUG: API response received:', response);
      return response;
    } catch (error) {
      console.error('DEBUG: Save effects failed with error:', error);
      console.error('DEBUG: Error details:', {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
      return { success: false, error: error.message };
    }
  }

  async getUserPreferences(data) {
    try {
      // Use makeApiCall to avoid CSP issues
      const response = await this.makeApiCall({
        endpoint: '/api/user/preferences',
        userToken: data.userToken
      });
      
      return response;
    } catch (error) {
      console.error('Get user preferences failed:', error);
      return { success: false, error: error.message };
    }
  }

  async storeData(data) {
    return new Promise((resolve) => {
      chrome.storage.local.set(data, resolve);
    });
  }

  async getStoredData(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve(result[key]);
      });
    });
  }

  async clearStoredData(key) {
    return new Promise((resolve) => {
      chrome.storage.local.remove([key], resolve);
    });
  }

  async saveAsPDF(data) {
    try {
      console.log('DEBUG: saveAsPDF called with data:', data);
      
      // Use Chrome's built-in print to PDF functionality
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {
            type: 'SAVE_PAGE_AS_PDF',
            pageUrl: data.pageUrl
          });
        }
      });
      
      // Return response in the expected format for API calls
      return {
        success: true,
        data: {
          content: 'PDF save initiated - check print dialog',
          message: 'PDF save initiated'
        }
      };
    } catch (error) {
      console.error('Error saving as PDF:', error);
      return { 
        success: false, 
        error: error.message,
        data: null
      };
    }
  }

  async saveImageAnnotation(data) {
    try {
      console.log('DEBUG: saveImageAnnotation called with data:', data);
      
      const response = await this.makeApiCall({
        endpoint: '/api/image-annotations',
        body: data
      });
      
      console.log('DEBUG: Image annotation API response:', response);
      return response;
    } catch (error) {
      console.error('Error saving image annotation:', error);
      return { success: false, error: error.message };
    }
  }

  createContextMenu() {
    chrome.contextMenus.create({
      id: "colorize",
      title: "Colorize",
      contexts: ["selection", "page"]
    });

    chrome.contextMenus.create({
      id: "highlight", 
      title: "Highlight",
      contexts: ["selection", "page"]
    });

    chrome.contextMenus.create({
      id: "annotate",
      title: "Annotate", 
      contexts: ["selection"]
    });

    chrome.contextMenus.create({
      id: "translate",
      title: "Translate",
      contexts: ["selection"]
    });

    chrome.contextMenus.create({
      id: "explain",
      title: "Explain",
      contexts: ["selection"]
    });

    chrome.contextMenus.create({
      id: "summarize",
      title: "Summarize Page",
      contexts: ["page"]
    });

    chrome.contextMenus.create({
      id: "save-pdf",
      title: "Save as PDF",
      contexts: ["page"]
    });

    chrome.contextMenus.create({
      id: "annotate-image",
      title: "Annotate Image",
      contexts: ["image"]
    });

    chrome.contextMenus.create({
      id: "store-image",
      title: "Store Image",
      contexts: ["image"]
    });
  }
}

// Initialize background service
new BackgroundService();
