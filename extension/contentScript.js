// Content script for AI Web Assistant
class ContentScriptManager {
  constructor() {
    // ── Page guard ─────────────────────────────────────────────
    // Do NOT run on the NeuralBrowse web app or browser-internal pages.
    const href = window.location.href;
    const host = window.location.hostname;
    const port = window.location.port;
    const protocol = window.location.protocol;

    const isWebApp    = (host === 'localhost' || host === '127.0.0.1') && port === '8001';
    const isBrowserUI = /^(chrome|chrome-extension|edge|moz-extension|about|opera|brave|vivaldi):/.test(protocol + href);

    if (isWebApp || isBrowserUI) {
      console.debug('[NeuralBrowse] Content script skipped on this page:', href);
      return;
    }
    // ───────────────────────────────────────────────────────────

    this.toolbar = null;
    this.sidePanel = null;
    this.appliedEffects = new Map(); // Track applied effects
    this.effectCounter = 0; // Counter for unique IDs
    
    // Webpage copy system flags (kept for compatibility)
    this.effectsContainer = null;
    this.isUsingCopy = false;
    
    // Drawing functionality
    this.isDrawing = false;
    this.drawingCanvas = null;
    this.drawingContext = null;
    this.drawingPanel = null;
    this.currentDrawingTool = 'pencil';
    this.currentColor = '#ff0000';
    this.currentLineWidth = 2;
    this.drawingData = [];
    this.currentPath = [];
    
    // Scroll tracking
    this.scrollX = window.scrollX || window.pageXOffset;
    this.scrollY = window.scrollY || window.pageYOffset;
    
    // Snapshot mode — set by backend when serving a local HTML snapshot
    this.isSnapshotMode = !!(window.__AI_SNAPSHOT_MODE__);

    this.setupMessageListeners();
    this.setupKeyboardShortcuts();
    this.setupBeforeUnloadWarning();
    
    if (this.isSnapshotMode) {
      // We are viewing a locally-saved snapshot: re-apply stored effects
      console.log('📄 Snapshot mode detected - re-applying saved effects');
      this.loadSnapshotEffects();
    } else {
      // Normal mode: load effects from storage / backend
      const isContinueWorking = window.location.hash.includes('ai-continue-working=true');
      if (isContinueWorking) {
        console.log('🚀 Continue working mode detected');
        this.showNotification('🚀 Loading your saved work...', 'info', 3000);
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      }
      this.loadEffectsFromStorage();
    }

    this.setupAutoSave();
    this.initializeDrawing();
  }

  initialize() {
    this.injectReactComponents();
    this.setupMessageListeners();
    this.setupKeyboardShortcuts();
  }

  injectReactComponents() {
    // Create shadow DOM to avoid conflicts
    this.shadowRoot = document.createElement('div');
    this.shadowRoot.id = 'ai-assistant-root';
    
    const shadow = this.shadowRoot.attachShadow({ mode: 'closed' });
    
    // Inject styles
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = chrome.runtime.getURL('styles/injected.css');
    shadow.appendChild(style);

    // Inject React components container
    const container = document.createElement('div');
    container.id = 'ai-assistant-container';
    shadow.appendChild(container);

    document.body.appendChild(this.shadowRoot);

    // Load React components
    this.loadReactComponents();
  }

  async loadReactComponents() {
    try {
      // Inject React and ReactDOM
      await this.loadScript('https://unpkg.com/react@18/umd/react.production.min.js');
      await this.loadScript('https://unpkg.com/react-dom@18/umd/react-dom.production.min.js');

      // Load our components
      const toolbarScript = await this.loadComponentScript('injectedUI/Toolbar.jsx');
      const sidePanelScript = await this.loadComponentScript('injectedUI/SidePanel.jsx');

      // Execute component scripts in shadow DOM context
      this.executeComponentScript(toolbarScript);
      this.executeComponentScript(sidePanelScript);

      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to load React components:', error);
    }
  }

  loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async loadComponentScript(path) {
    const response = await fetch(chrome.runtime.getURL(path));
    return await response.text();
  }

  executeComponentScript(scriptContent) {
    const script = document.createElement('script');
    script.textContent = scriptContent;
    this.shadowRoot.shadowRoot.appendChild(script);
  }

  setupMessageListeners() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true;
    });

    // Listen for messages from the web app (like auth success)
    window.addEventListener('message', (event) => {
      if (event.source !== window) return;
      if (event.data && event.data.type === 'NEURALBROWSE_AUTH_SUCCESS') {
        chrome.runtime.sendMessage({
          type: 'AUTH_SUCCESS',
          token: event.data.token,
          user: event.data.user
        });
      }
    }, false);
  }

  setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Ctrl+Shift+A to toggle AI assistant
      if (e.ctrlKey && e.shiftKey && e.key === 'A') {
        e.preventDefault();
        this.toggleAIAssistant();
      }
      
      // Ctrl+Shift+D to toggle drawing panel
      if (e.ctrlKey && e.shiftKey && e.key === 'D') {
        e.preventDefault();
        this.toggleDrawingPanel();
      }
    });
  }

  handleMessage(request, sender, sendResponse) {
    switch (request.type) {
      case 'EXECUTE_TASK':
        this.executeTask(request.data);
        sendResponse({ success: true });
        break;

      case 'TOGGLE_TOOLBAR':
        this.toggleToolbar();
        sendResponse({ success: true });
        break;

      case 'TOGGLE_SIDE_PANEL':
        this.toggleSidePanel();
        sendResponse({ success: true });
        break;

      case 'GET_SELECTED_TEXT':
        const selectedText = window.getSelection().toString().trim();
        sendResponse({ text: selectedText });
        break;

      case 'EXECUTE_TASK_WITH_SELECTION':
        console.log('DEBUG: EXECUTE_TASK_WITH_SELECTION received:', request);
        this.executeTaskWithSelection(request);
        sendResponse({ success: true });
        break;

      case 'SAVE_PAGE_AS_PDF':
        this.savePageAsPDF();
        sendResponse({ success: true });
        break;

      case 'ANNOTATE_IMAGE':
        this.annotateImage(request);
        sendResponse({ success: true });
        break;

      case 'EXECUTE_PAGE_TASK':
        this.executePageTask(request);
        sendResponse({ success: true });
        break;

      case 'SAVE_EFFECTS':
        this.saveEffectsToStorage();
        sendResponse({ success: true });
        break;

      case 'EXTRACT_PAGE_FIELDS':
        sendResponse({ success: true, data: this.extractPageFields() });
        break;

      case 'FILL_FORM_FIELDS':
        this.fillFormFields(request.data);
        sendResponse({ success: true });
        break;

      case 'SHOW_TOAST':
        this.showNotification(request.message, request.toastType || 'info');
        sendResponse({ success: true });
        break;

      case 'STORE_ALL_IMAGES':
        this.storeAllImages(request);
        sendResponse({ success: true });
        break;

      default:
        sendResponse({ success: false, error: 'Unknown message type' });
    }
  }

  async storeAllImages() {
    this.showNotification('⏳ Scanning for images...', 'info');
    
    // Find all images on the page
    const images = Array.from(document.querySelectorAll('img'));
    let storedCount = 0;
    
    for (const img of images) {
      // Filter out invalid, tiny tracking pixels, or empty sources
      const src = img.src;
      if (!src || src.startsWith('data:') || img.naturalWidth < 50 || img.naturalHeight < 50) {
        continue;
      }
      
      const imageInfo = {
        page_url: window.location.href,
        image_url: src,
        image_alt: img.alt || '',
        annotation_text: '',
        tags: ['Stored', 'Bulk']
      };
      
      try {
        await new Promise((resolve) => {
          chrome.runtime.sendMessage({
            type: 'SAVE_IMAGE_ANNOTATION',
            data: imageInfo
          }, (response) => {
            if (response && response.success) {
              storedCount++;
            }
            resolve();
          });
        });
      } catch (e) {
        console.error('DEBUG: Failed to bulk store image', e);
      }
    }
    
    if (storedCount > 0) {
      this.showNotification(`✅ Successfully stored ${storedCount} images!`, 'success');
    } else {
      this.showNotification(`⚠️ No valid images found to store.`, 'info');
    }
  }

  fillFormFields(fieldsData) {
    console.log('DEBUG: Filling form fields:', fieldsData);
    let filledCount = 0;

    fieldsData.forEach(field => {
      try {
        const element = document.querySelector(field.selector);
        if (element && field.value) {
          // Highlight the field briefly so the user sees it was filled
          const originalBorder = element.style.border;
          const originalBackground = element.style.backgroundColor;
          
          element.style.border = '2px solid #4CAF50';
          element.style.backgroundColor = '#e8f5e9';
          
          // Set value based on element type
          if (element.type === 'checkbox' || element.type === 'radio') {
            element.checked = field.value === 'true' || field.value === true;
          } else {
            element.value = field.value;
          }
          
          // Dispatch events so React/Vue/Angular forms register the change
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          
          filledCount++;
          
          // Revert visual highlight after 2 seconds
          setTimeout(() => {
            element.style.border = originalBorder;
            element.style.backgroundColor = originalBackground;
          }, 2000);
        } else {
          console.warn('DEBUG: Could not find element for selector:', field.selector);
        }
      } catch (error) {
        console.error('DEBUG: Error filling field:', field.selector, error);
      }
    });
    
    if (filledCount > 0) {
      const msg = document.createElement('div');
      msg.className = 'ai-print-hidden';
      msg.style.cssText = `
        position: fixed; top: 20px; right: 20px; background: #4CAF50; color: white;
        padding: 12px 20px; border-radius: 8px; z-index: 10000; font-family: sans-serif;
        font-size: 14px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      `;
      msg.textContent = `✅ Filled ${filledCount} fields automatically`;
      document.body.appendChild(msg);
      setTimeout(() => msg.remove(), 3000);
    }
  }

  async executeTask(taskData) {
    try {
      console.log('DEBUG: executeTask called with:', taskData);
      
      // Check if user token is provided
      if (!taskData.userToken) {
        console.log('DEBUG: No user token provided');
        this.showError('Authentication required. Please login.');
        return;
      }
      
      console.log('DEBUG: User token exists, proceeding with task');

      // Show loading state
      this.showLoadingState();

      // Send task to backend API with user token
      const response = await new Promise((resolve) => {
        chrome.runtime.sendMessage({
          type: 'API_REQUEST',
          data: {
            action: taskData.action,
            content: taskData.selectedText || this.getPageContent(),
            url: window.location.href,
            context: this.getPageContext(),
            userToken: taskData.userToken // Pass token directly
          }
        }, (response) => {
          console.log('DEBUG: Chrome runtime response callback:', response);
          resolve(response);
        });
      });

      console.log('DEBUG: API Response received:', response);
      console.log('DEBUG: Response type:', typeof response);
      console.log('DEBUG: Response keys:', response ? Object.keys(response) : 'undefined');

      if (!response) {
        console.log('DEBUG: Response is undefined, checking for error');
        this.showError('No response from server');
        return;
      }

      if (response.success) {
        console.log('DEBUG: Full response structure:', JSON.stringify(response, null, 2));
        
        // Handle backend response structure
        const actualData = response.data?.content || response.data;
        
        // Check if actualData is an object with content property
        if (actualData && typeof actualData === 'object' && actualData.content) {
          console.log('DEBUG: Using actualData.content:', actualData.content);
          this.processTaskResult(actualData.content, taskData);
        } else if (actualData && typeof actualData === 'string') {
          console.log('DEBUG: Using actualData as string:', actualData);
          this.processTaskResult(actualData, taskData);
        } else {
          console.log('DEBUG: Could not extract content, using fallback:', actualData);
          this.processTaskResult(actualData, taskData);
        }
      } else {
        console.log('DEBUG: Response error:', response.error);
        this.showError(response.error || 'Unknown error occurred');
      }
    } catch (error) {
      console.error('Task execution error:', error);
      this.showError(error.message);
    }
  }

  async executePageTask(request) {
    try {
      console.log('Content Script - Executing page task:', request);
      console.log('Content Script - Token:', request.userToken ? 'exists' : 'missing');
      
      // Check if user token is provided
      if (!request.userToken) {
        console.error('Content Script - No token provided');
        this.showError('Authentication required. Please login.');
        return;
      }

      // Show loading state
      this.showLoadingState();

      // Send task to backend API with user token for whole page
      const response = await chrome.runtime.sendMessage({
        type: 'API_REQUEST',
        data: {
          action: request.action,
          content: this.getPageContent(),
          url: window.location.href,
          context: this.getPageContext(),
          userToken: request.userToken // Pass token directly
        }
      });

      console.log('API Response:', response);

      if (response.success) {
        console.log('DEBUG: executeTaskWithSelection response structure:', JSON.stringify(response, null, 2));
        
        // Handle backend response structure
        const actualData = response.data?.content || response.data;
        
        // Check if actualData is an object with content property
        if (actualData && typeof actualData === 'object' && actualData.content) {
          console.log('DEBUG: executeTaskWithSelection using actualData.content:', actualData.content);
          this.processTaskResult(actualData.content, request);
        } else if (actualData && typeof actualData === 'string') {
          console.log('DEBUG: executeTaskWithSelection using actualData as string:', actualData);
          this.processTaskResult(actualData, request);
        } else {
          console.log('DEBUG: executeTaskWithSelection could not extract content, using fallback:', actualData);
          this.processTaskResult(actualData, request);
        }
      } else {
        console.log('DEBUG: executeTaskWithSelection response error:', response.error);
        this.showError(response.error || 'Unknown error occurred');
      }
    } catch (error) {
      console.error('Page task execution error:', error);
      this.showError(error.message);
    }
  }

  async executeTaskWithSelection(request) {
    try {
      console.log('DEBUG: executeTaskWithSelection called with:', request);
      console.log('DEBUG: Action:', request.action);
      console.log('DEBUG: Selected text:', request.selectedText);
      console.log('DEBUG: Page URL:', request.pageUrl);
      console.log('DEBUG: Token exists:', !!request.userToken);
      
      // Check if user token is provided
      if (!request.userToken) {
        console.error('DEBUG: No token provided in executeTaskWithSelection');
        this.showError('Authentication required. Please login.');
        return;
      }
      
      console.log('DEBUG: Token validation passed, proceeding with task');

      // Get selected text and closest element
      let selectedText = '';
      let closestElement = null;
      let elementInfo = null;

      // Use selectedText from request if available (from context menu), otherwise get from selection
      if (request.selectedText) {
        selectedText = request.selectedText;
        console.log('Content Script - Using selected text from request:', selectedText);
      } else {
        const selection = window.getSelection();
        selectedText = selection.toString().trim();
        console.log('Content Script - Selected text from DOM:', selectedText);
        console.log('Content Script - Selection range count:', selection.rangeCount);
      }

      if (selectedText) {
        // Try to find the closest element containing this text
        if (window.getSelection().rangeCount > 0) {
          const range = window.getSelection().getRangeAt(0);
          closestElement = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE 
            ? range.commonAncestorContainer 
            : range.commonAncestorContainer.parentElement;
        } else {
          // Fallback: try to find element containing the selected text
          const allElements = document.querySelectorAll('*');
          for (let elem of allElements) {
            if (elem.textContent.includes(selectedText)) {
              closestElement = elem;
              break;
            }
          }
        }
        
        if (closestElement) {
          elementInfo = {
            tagName: closestElement.tagName,
            className: closestElement.className,
            id: closestElement.id,
            text: selectedText
          };
          console.log('Content Script - Closest element:', elementInfo);
        }
      } else {
        console.log('Content Script - No selection found');
      }

      // Show loading state
      this.showLoadingState();

      // Send task to backend API with user token and element info
      const response = await chrome.runtime.sendMessage({
        type: 'API_REQUEST',
        data: {
          action: request.action,
          // For custom prompts, the 'content' field in the request is the prompt itself
          content: request.action === 'custom_prompt' ? request.content : (selectedText || this.getPageContent()),
          url: window.location.href,
          context: {
            ...this.getPageContext(),
            page_content: this.getPageContent(), // Always provide full page as context
            selectedText: selectedText,
            selectedElement: elementInfo
          },
          userToken: request.userToken // Pass token directly
        }
      });

      console.log('API Response:', response);

      if (response.success) {
        // Process the response and inject near the closest element
        // Handle backend response structure
        const actualData = response.data?.content || response.data;
        this.processTaskResultWithElement(actualData, request, closestElement, selectedText);
      } else {
        this.showError(response.error);
      }
    } catch (error) {
      console.error('Task execution error:', error);
      this.showError(error.message);
    }
  }

  getPageContent() {
    return document.body.innerText;
  }

  getPageContext() {
    return {
      title: document.title,
      url: window.location.href,
      timestamp: Date.now()
    };
  }

  processTaskResult(result, originalTask) {
    // Remove loading state
    const loading = document.getElementById('ai-loading');
    if (loading) {
      loading.remove();
    }

    switch (originalTask.action) {
      case 'summarize':
        this.showSummary(result.content || result);
        break;

      case 'explain':
        this.showExplanation(result.content || result, originalTask.selectedText);
        break;

      case 'translate':
        this.showTranslation(result.content || result);
        break;

      case 'annotate':
        this.showAnnotation(result.content, originalTask.selectedText);
        break;

      case 'colorize':
        this.colorizeElements(result.elements);
        break;

      case 'highlight':
        if (result.javascript) {
          this.executeJavaScript(result.javascript);
        } else {
          this.highlightElements(result.elements);
        }
        break;

      case 'zoom_panel':
        if (result.javascript) {
          this.executeJavaScript(result.javascript);
        }
        this.showGenericResult(result.instructions || result.content);
        break;

      case 'custom_prompt':
      default:
        this.showSummary(result.content || result);
        break;
    }
  }

  processTaskResultWithElement(result, originalTask, closestElement, selectedText) {
    // Remove loading state
    const loading = document.getElementById('ai-loading');
    if (loading) {
      loading.remove();
    }

    switch (originalTask.action) {
      case 'summarize':
        this.injectSummaryNearElement(result.content || result, closestElement);
        break;

      case 'explain':
        this.injectExplanationNearElement(result.content || result, closestElement, selectedText);
        break;

      case 'translate':
        this.injectTranslationNearElement(result.content || result, closestElement, selectedText);
        break;

      case 'annotate':
        if (selectedText) {
          // Show annotation text box for user input
          this.showAnnotationBox(selectedText, closestElement);
        } else {
          this.injectAnnotationNearElement(result.content || result, closestElement, selectedText);
        }
        break;

      case 'highlight':
        // Handle highlight directly without AI
        this.applyHighlightEffect(selectedText || this.getPageContent());
        break;

      case 'colorize':
        // Handle colorize directly without AI
        this.applyColorizeEffect(selectedText || this.getPageContent());
        break;

      case 'zoom_panel':
        if (result.javascript) {
          this.executeJavaScript(result.javascript);
        }
        this.showGenericResult(result.instructions || result.content);
        break;

      case 'custom_prompt':
      default:
        this.injectSummaryNearElement(result.content || result, closestElement);
        break;
    }
  }

  showSummary(summary) {
    console.log('DEBUG: showSummary called with:', summary);
    
    // Inject summary into DOM at the top of the body
    this.injectSummaryIntoDOM(summary);
    
    // Also update side panel for consistency
    this.updateSidePanel('summary', summary);
  }

  injectSummaryIntoDOM(summary) {
    try {
      // Create summary container
      const summaryContainer = document.createElement('div');
      summaryContainer.className = 'ai-summary-container';
      summaryContainer.style.cssText = `
        position: relative;
        width: 100%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 20px;
        margin: 0 0 20px 0;
        border-radius: 12px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 16px;
        line-height: 1.6;
        box-shadow: 0 8px 32px rgba(0,0,0,0.1);
        z-index: 1000;
        animation: slideDown 0.5s ease-out;
      `;

      // Add close button
      const closeButton = document.createElement('button');
      closeButton.innerHTML = '✕';
      closeButton.style.cssText = `
        position: absolute;
        top: 10px;
        right: 15px;
        background: rgba(255,255,255,0.2);
        border: none;
        color: white;
        font-size: 18px;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.3s ease;
      `;
      closeButton.onmouseover = () => closeButton.style.background = 'rgba(255,255,255,0.3)';
      closeButton.onmouseout = () => closeButton.style.background = 'rgba(255,255,255,0.2)';
      closeButton.onclick = () => summaryContainer.remove();

      // Add summary header
      const header = document.createElement('div');
      header.innerHTML = `
        <div style="display: flex; align-items: center; margin-bottom: 15px;">
          <span style="font-size: 24px; margin-right: 10px;">📄</span>
          <h3 style="margin: 0; font-size: 20px; font-weight: 600;">Page Summary</h3>
        </div>
      `;

      // Add summary content
      const content = document.createElement('div');
      content.innerHTML = `
        <div style="background: rgba(255,255,255,0.1); padding: 15px; border-radius: 8px; margin-top: 10px;">
          ${summary}
        </div>
      `;

      // Add CSS animation
      const style = document.createElement('style');
      style.textContent = `
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `;
      document.head.appendChild(style);

      // Assemble the container
      summaryContainer.appendChild(closeButton);
      summaryContainer.appendChild(header);
      summaryContainer.appendChild(content);

      // Insert at the top of the body
      const body = document.body;
      if (body.firstChild) {
        body.insertBefore(summaryContainer, body.firstChild);
      } else {
        body.appendChild(summaryContainer);
      }

      console.log('DEBUG: Summary injected into DOM successfully');
      
    } catch (error) {
      console.error('DEBUG: Error injecting summary into DOM:', error);
    }
  }

  showExplanation(explanation, selectedText = '') {
    if (selectedText) {
      // Inject explanation next to selected text
      this.injectAnnotation(selectedText, explanation, 'explanation');
    } else {
      this.showInlineTooltip(explanation);
    }
  }

  showAnnotation(annotation, selectedText = '') {
    if (selectedText) {
      // Inject annotation next to selected text
      this.injectAnnotation(selectedText, annotation, 'annotation');
    } else {
      this.updateSidePanel('annotation', annotation);
    }
  }

  injectSummaryNearElement(summary, element) {
    const summaryEl = document.createElement('div');
    summaryEl.className = 'ai-injected-summary';
    summaryEl.innerHTML = `
      <div class="ai-injected-header">
        <span class="ai-injected-type">📝 Summary</span>
        <button class="ai-injected-close" onclick="this.parentElement.parentElement.remove()">×</button>
      </div>
      <div class="ai-injected-content">${summary}</div>
    `;
    
    // Insert after the element if it exists, otherwise fall back to top of DOM
    if (element && element.parentNode) {
      element.parentNode.insertBefore(summaryEl, element.nextSibling);
    } else {
      this.injectSummaryIntoDOM(summary);
    }
  }

  injectExplanationNearElement(explanation, element, selectedText) {
    // Add effect tracking to the original element first
    const effectId = this.addEffectToElement(element, 'explanation', explanation);
    
    const explanationEl = document.createElement('div');
    explanationEl.className = 'ai-injected-explanation';
    explanationEl.setAttribute('data-ai-injected-for', effectId); // Link to element
    explanationEl.innerHTML = `
      <div class="ai-injected-header">
        <span class="ai-injected-type">💡 Explanation</span>
        <button class="ai-injected-close" onclick="this.parentElement.parentElement.remove()">×</button>
      </div>
      <div class="ai-injected-content">
        <div class="ai-injected-original">"${selectedText}"</div>
        <div class="ai-injected-text">${explanation}</div>
      </div>
    `;
    
    // Insert after the element using ID
    const targetElement = document.getElementById(effectId);
    if (targetElement) {
      targetElement.parentNode.insertBefore(explanationEl, targetElement.nextSibling);
    }
  }

  injectTranslationNearElement(translation, element, selectedText) {
    // Add effect tracking to the original element first
    const effectId = this.addEffectToElement(element, 'translation', translation);
    
    const translationEl = document.createElement('div');
    translationEl.className = 'ai-injected-translation';
    translationEl.setAttribute('data-ai-injected-for', effectId); // Link to element
    translationEl.innerHTML = `
      <div class="ai-injected-header">
        <span class="ai-injected-type">🌐 Translation</span>
        <button class="ai-injected-close" onclick="this.parentElement.parentElement.remove()">×</button>
      </div>
      <div class="ai-injected-content">
        <div class="ai-injected-original">"${selectedText}"</div>
        <div class="ai-injected-text">${translation}</div>
      </div>
    `;
    
    // Insert after the element using ID
    const targetElement = document.getElementById(effectId);
    if (targetElement) {
      targetElement.parentNode.insertBefore(translationEl, targetElement.nextSibling);
    }
  }

  injectAnnotationNearElement(annotation, element, selectedText) {
    // Add effect tracking to the original element first
    const effectId = this.addEffectToElement(element, 'annotation', annotation);
    
    const annotationEl = document.createElement('div');
    annotationEl.className = 'ai-injected-annotation';
    annotationEl.setAttribute('data-ai-injected-for', effectId); // Link to element
    annotationEl.innerHTML = `
      <div class="ai-injected-header">
        <span class="ai-injected-type">📝 Annotation</span>
        <button class="ai-injected-close" onclick="this.parentElement.parentElement.remove()">×</button>
      </div>
      <div class="ai-injected-content">
        <div class="ai-injected-original">"${selectedText}"</div>
        <div class="ai-injected-text">${annotation}</div>
      </div>
    `;
    
    // Insert after the element using ID
    const targetElement = document.getElementById(effectId);
    if (targetElement) {
      targetElement.parentNode.insertBefore(annotationEl, targetElement.nextSibling);
    }
  }

  injectAnnotation(originalText, annotation, type) {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      
      // Create annotation element
      const annotationEl = document.createElement('div');
      annotationEl.className = `ai-annotation ai-${type}`;
      annotationEl.innerHTML = `
        <div class="ai-annotation-header">
          <span class="ai-annotation-type">${type.charAt(0).toUpperCase() + type.slice(1)}:</span>
          <button class="ai-annotation-close" onclick="this.parentElement.parentElement.remove()">×</button>
        </div>
        <div class="ai-annotation-content">${annotation}</div>
      `;
      
      // Insert annotation after the selected text
      range.insertNode(annotationEl);
      
      // Clear selection
      selection.removeAllRanges();
    }
  }

  colorizeElements(selectors) {
    const colors = ['#ffeb3b', '#ff9800', '#4caf50', '#2196f3', '#9c27b0'];
    let colorIndex = 0;
    
    selectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(element => {
        element.style.backgroundColor = colors[colorIndex % colors.length];
        element.style.padding = '2px 4px';
        element.style.borderRadius = '3px';
        colorIndex++;
      });
    });
  }

  showTranslation(translation) {
    this.showInlineTooltip(translation);
  }

  highlightElements(selectors) {
    if (!selectors || !Array.isArray(selectors)) {
      console.error('Invalid selectors provided:', selectors);
      return;
    }
    
    selectors.forEach(selector => {
      try {
        const elements = document.querySelectorAll(selector);
        elements.forEach(element => {
          // Check if element has AI effect ID for styling
          const effectId = element.getAttribute('data-ai-effect-id');
          if (effectId) {
            // Use ID-based styling for tracked elements
            element.classList.add('ai-highlight');
            element.style.backgroundColor = '#ffeb3b';
            element.style.border = '2px solid #ffc107';
            element.style.borderRadius = '4px';
            element.style.padding = '2px';
          } else {
            // Fallback for untracked elements
            element.classList.add('ai-highlight');
          }
        });
      } catch (error) {
        console.error('Error applying highlight to selector:', selector, error);
      }
    });
  }

  showNotification(message, type = 'info', duration = 3000) {
    // Add CSS animations if not already added
    if (!document.getElementById('ai-notification-styles')) {
      const style = document.createElement('style');
      style.id = 'ai-notification-styles';
      style.textContent = `
        @keyframes slideInRight {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        
        @keyframes slideOutRight {
          from {
            transform: translateX(0);
            opacity: 1;
          }
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `ai-notification ai-notification-${type}`;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : type === 'warning' ? '#f59e0b' : '#3b82f6'};
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      z-index: 1000000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      font-weight: 500;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      max-width: 300px;
      word-wrap: break-word;
      animation: slideInRight 0.3s ease-out;
    `;
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    // Remove notification after duration
    setTimeout(() => {
      if (notification.parentNode) {
        notification.style.animation = 'slideOutRight 0.3s ease-in';
        setTimeout(() => {
          if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, 300);
      }
    }, duration);
  }

  showInlineTooltip(content) {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      
      const tooltip = document.createElement('div');
      tooltip.className = 'ai-tooltip';
      
      // Handle both string and object content
      let displayContent = content;
      if (typeof content === 'object') {
        displayContent = content.content || JSON.stringify(content);
      }
      
      tooltip.textContent = displayContent;
      tooltip.style.position = 'absolute';
      tooltip.style.left = `${rect.left + window.scrollX}px`;
      tooltip.style.top = `${rect.bottom + window.scrollY + 5}px`;
      
      document.body.appendChild(tooltip);
      
      // Remove tooltip after 5 seconds
      setTimeout(() => {
        if (tooltip.parentNode) {
          tooltip.parentNode.removeChild(tooltip);
        }
      }, 5000);
    }
  }

  updateSidePanel(type, content) {
    // Handle both string and object content
    let displayContent = content;
    if (typeof content === 'object') {
      displayContent = content.content || JSON.stringify(content);
    }
    
    if (this.sidePanel) {
      this.sidePanel.updateContent(type, displayContent);
    } else {
      this.toggleSidePanel();
      setTimeout(() => {
        if (this.sidePanel) {
          this.sidePanel.updateContent(type, displayContent);
        }
      }, 100);
    }
  }

  showGenericResult(content) {
    this.updateSidePanel('result', content);
  }

  showLoadingState() {
    // Show loading indicator
    const loading = document.createElement('div');
    loading.id = 'ai-loading';
    loading.className = 'ai-loading';
    loading.textContent = 'Processing...';
    document.body.appendChild(loading);
  }

  showError(error) {
    // Remove loading state
    const loading = document.getElementById('ai-loading');
    if (loading) {
      loading.remove();
    }

    // Show error message
    const errorDiv = document.createElement('div');
    errorDiv.className = 'ai-error';
    errorDiv.textContent = `Error: ${error}`;
    document.body.appendChild(errorDiv);

    setTimeout(() => {
      if (errorDiv.parentNode) {
        errorDiv.parentNode.removeChild(errorDiv);
      }
    }, 3000);
  }

  toggleAssistant() {
    this.toggleToolbar();
    this.toggleSidePanel();
  }

  toggleToolbar() {
    console.log('DEBUG: toggleToolbar called, toolbar exists:', !!this.toolbar);
    if (this.toolbar) {
      this.toolbar.toggle();
    } else {
      console.log('DEBUG: Toolbar not initialized, trying to initialize');
      this.initialize();
    }
  }

  toggleSidePanel() {
    if (this.sidePanel) {
      this.sidePanel.toggle();
    }
  }

  executeJavaScript(javascriptCode) {
    try {
      // Create a script element to execute the JavaScript
      const script = document.createElement('script');
      script.textContent = javascriptCode;
      document.head.appendChild(script);
      document.head.removeChild(script);
    } catch (error) {
      console.error('Error executing JavaScript:', error);
      this.showError('Failed to execute JavaScript');
    }
  }

  generateUniqueId() {
    return `ai-effect-${++this.effectCounter}-${Date.now()}`;
  }

  async getStoredToken() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['authToken'], (result) => {
        resolve(result.authToken);
      });
    });
  }

  async getUserPreferences() {
    try {
      const token = await this.getStoredToken();
      const response = await chrome.runtime.sendMessage({
        type: 'GET_USER_PREFERENCES',
        data: {
          userToken: token
        }
      });
      
      if (response && response.success) {
        return response.data;
      } else {
        console.error('Failed to get user preferences:', response?.error);
        return this.getDefaultPreferences();
      }
    } catch (error) {
      console.error('Error getting user preferences:', error);
      return this.getDefaultPreferences();
    }
  }

  getDefaultPreferences() {
    return {
      highlight_color: '#ff6b35',
      highlight_border_width: '3px',
      colorize_color: '#e91e63',
      colorize_font_size: 'inherit',
      colorize_font_weight: 'bold'
    };
  }

  async applyColorizeEffect(selectedText) {
    const preferences = await this.getUserPreferences();
    const selection = window.getSelection();
    
    if (selection.rangeCount > 0 && selectedText) {
      const range = selection.getRangeAt(0);
      const element = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE 
        ? range.commonAncestorContainer 
        : range.commonAncestorContainer.parentElement;
      
      if (element) {
        this.addEffectToElement(element, 'colorize', 'Text colorized');
        
        // Apply user's colorize preferences
        const style = `color: ${preferences.colorize_color} !important; font-size: ${preferences.colorize_font_size} !important; font-weight: ${preferences.colorize_font_weight} !important;`;
        element.setAttribute('style', style);
      }
    } else {
      // Apply to all text elements if no selection
      const textElements = document.querySelectorAll('p, span, div, h1, h2, h3, h4, h5, h6, li, td, th');
      textElements.forEach(element => {
        if (element.textContent.trim()) {
          this.addEffectToElement(element, 'colorize', 'Text colorized');
          
          const style = `color: ${preferences.colorize_color} !important; font-size: ${preferences.colorize_font_size} !important; font-weight: ${preferences.colorize_font_weight} !important;`;
          element.setAttribute('style', style);
        }
      });
    }
  }

  async applyHighlightEffect(selectedText) {
    const preferences = await this.getUserPreferences();
    const selection = window.getSelection();
    
    if (selection.rangeCount > 0 && selectedText) {
      const range = selection.getRangeAt(0);
      const element = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE 
        ? range.commonAncestorContainer 
        : range.commonAncestorContainer.parentElement;
      
      if (element) {
        this.addEffectToElement(element, 'highlight', 'Element highlighted');
        
        // Wrap element in styled container with user's highlight preferences
        const wrapper = document.createElement('div');
        const style = `border: ${preferences.highlight_border_width} solid ${preferences.highlight_color} !important; border-radius: 4px !important; padding: 2px !important; display: inline-block !important;`;
        wrapper.setAttribute('style', style);
        wrapper.className = 'ai-highlight-wrapper';
        
        // Move element inside wrapper
        element.parentNode.insertBefore(wrapper, element);
        wrapper.appendChild(element);
      }
    } else {
      // Apply to all text elements if no selection
      const textElements = document.querySelectorAll('p, span, div, h1, h2, h3, h4, h5, h6, li, td, th');
      textElements.forEach(element => {
        if (element.textContent.trim()) {
          this.addEffectToElement(element, 'highlight', 'Element highlighted');
          
          const wrapper = document.createElement('div');
          const style = `border: ${preferences.highlight_border_width} solid ${preferences.highlight_color} !important; border-radius: 4px !important; padding: 2px !important; display: inline-block !important;`;
          wrapper.setAttribute('style', style);
          wrapper.className = 'ai-highlight-wrapper';
          
          element.parentNode.insertBefore(wrapper, element);
          wrapper.appendChild(element);
        }
      });
    }
  }

  addEffectToElement(element, effectType, content) {
    const effectId = this.generateUniqueId();
    
    // Generate unique identifier for the element
    const elementIdentifier = this.generateUniqueIdentifier(element);
    
    // ALWAYS add ID to element (even if it already has one, create a new one)
    const originalId = element.id;
    element.id = effectId;
    
    // Track effect with structured data
    this.appliedEffects.set(effectId, {
      elementId: elementIdentifier, // Use unique identifier instead of just ID
      originalId: originalId, // Keep track of original ID
      effectType: effectType,
      content: content,
      timestamp: Date.now(),
      element: element, // Store reference
      elementIdentifier: elementIdentifier // Store the unique identifier
    });
    
    // Add visual indicators
    element.setAttribute('data-ai-effect', effectType);
    element.setAttribute('data-ai-effect-id', effectId);
    if (originalId) {
      element.setAttribute('data-original-id', originalId);
    }
    
    return effectId;
  }

  setupBeforeUnloadWarning() {
    window.addEventListener('beforeunload', (event) => {
      if (this.appliedEffects.size > 0) {
        // Save synchronously before unload (async dialogs are blocked by browsers)
        this.saveEffectsToStorage();
        event.preventDefault();
        event.returnValue = 'You have unsaved AI effects on this page.';
        return event.returnValue;
      }
    });
  }

  showAnnotationBox(selectedText, element) {
    // Create annotation input modal
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      z-index: 10000;
      min-width: 400px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;
    
    modal.innerHTML = `
      <h3 style="margin: 0 0 15px 0; color: #333;">Add Annotation</h3>
      <p style="margin: 0 0 10px 0; color: #666; font-size: 12px;">Selected text: "${selectedText}"</p>
      <textarea id="annotationInput" placeholder="Type your annotation here..." style="width: 100%; height: 80px; padding: 8px; border: 1px solid #ddd; border-radius: 4px; resize: vertical; font-family: inherit;"></textarea>
      <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 15px;">
        <button id="cancelAnnotation" style="padding: 8px 16px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;">Cancel</button>
        <button id="saveAnnotation" style="padding: 8px 16px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;">Save Annotation</button>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Focus on input
    setTimeout(() => {
      document.getElementById('annotationInput').focus();
    }, 100);
    
    return new Promise((resolve) => {
      document.getElementById('cancelAnnotation').onclick = () => {
        document.body.removeChild(modal);
        resolve(null);
      };
      
      document.getElementById('saveAnnotation').onclick = () => {
        const annotationText = document.getElementById('annotationInput').value.trim();
        if (annotationText) {
          document.body.removeChild(modal);
          // Add effect tracking and inject annotation
          const effectId = this.addEffectToElement(element, 'annotate', annotationText);
          this.injectAnnotationNearElement(annotationText, element, selectedText);
          resolve(effectId);
        }
      };
    });
  }

  savePageAsPDF() {
    try {
      console.log('DEBUG: savePageAsPDF called');
      
      // Show saving indicator
      const notification = document.createElement('div');
      notification.className = 'ai-print-hidden';
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        z-index: 10000;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      `;
      notification.textContent = '📄 Saving as PDF...';
      document.body.appendChild(notification);
      
      // Use Chrome's print functionality to save as PDF
      setTimeout(() => {
        window.print();
        
        // Remove notification after a delay
        setTimeout(() => {
          if (document.body.contains(notification)) {
            document.body.removeChild(notification);
          }
        }, 3000);
      }, 1000);
      
    } catch (error) {
      console.error('Error saving as PDF:', error);
      
      // Show error notification
      const errorNotification = document.createElement('div');
      errorNotification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #f44336;
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        z-index: 10000;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      `;
      errorNotification.textContent = '❌ Error saving PDF';
      document.body.appendChild(errorNotification);
      
      setTimeout(() => {
        if (document.body.contains(errorNotification)) {
          document.body.removeChild(errorNotification);
        }
      }, 5000);
    }
  }

  annotateImage(request) {
    try {
      console.log('DEBUG: annotateImage called with:', request);
      
      // Find the image element safely
      let img = null;
      try {
        const images = document.querySelectorAll('img');
        for (const i of images) {
          if (i.src === request.imageUrl || i.getAttribute('src') === request.imageUrl) {
            img = i;
            break;
          }
        }
      } catch(e) {
        console.warn('DEBUG: Safely caught error looking for image:', e);
      }
      
      if (!img) {
        console.warn('DEBUG: Exact Image element not found, proceeding with URL only');
      }
      
      // Get image information
      const imageInfo = {
        page_url: request.pageUrl,
        image_url: request.imageUrl,
        image_alt: img ? (img.alt || request.imageAlt) : (request.imageAlt || ''),
        image_title: img ? (img.title || '') : '',
        image_width: img ? (img.naturalWidth || img.width) : null,
        image_height: img ? (img.naturalHeight || img.height) : null,
        image_format: request.imageUrl.split('.').pop().split('?')[0] || 'unknown',
        xpath: img ? this.getXPath(img) : null,
        css_selector: img ? this.getCssSelector(img) : null,
        context_text: img ? this.getImageContext(img) : null
      };
      
      console.log('DEBUG: Image info collected:', imageInfo);
      
      // Show annotation dialog
      this.showImageAnnotationDialog(imageInfo, request.userToken);
      
    } catch (error) {
      console.error('DEBUG: Error in annotateImage:', error);
      this.showError('Failed to annotate image');
    }
  }

  showImageAnnotationDialog(imageInfo, userToken) {
    // Create modal dialog
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: white;
      padding: 25px;
      border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      z-index: 10000;
      min-width: 400px;
      max-width: 600px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;
    
    modal.innerHTML = `
      <h3 style="margin: 0 0 20px 0; color: #333; display: flex; align-items: center;">
        <span style="margin-right: 10px;">🖼️</span> Annotate Image
      </h3>
      
      <div style="margin-bottom: 15px;">
        <img src="${imageInfo.imageUrl}" style="max-width: 100%; max-height: 200px; border-radius: 8px; margin-bottom: 10px;">
      </div>
      
      <div style="margin-bottom: 15px;">
        <label style="display: block; margin-bottom: 5px; color: #666; font-weight: 500;">Your Annotation:</label>
        <textarea id="annotationText" placeholder="Add your notes about this image..." style="width: 100%; height: 80px; padding: 8px; border: 1px solid #ddd; border-radius: 6px; resize: vertical; font-family: inherit;"></textarea>
      </div>
      
      <div style="margin-bottom: 15px;">
        <label style="display: block; margin-bottom: 5px; color: #666; font-weight: 500;">Tags (comma separated):</label>
        <input type="text" id="annotationTags" placeholder="e.g., important, diagram, reference" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 6px; font-family: inherit;">
      </div>
      
      <div style="display: flex; gap: 10px; justify-content: flex-end;">
        <button id="cancelAnnotation" style="padding: 10px 20px; background: #f44336; color: white; border: none; border-radius: 6px; cursor: pointer;">Cancel</button>
        <button id="saveAnnotation" style="padding: 10px 20px; background: #4CAF50; color: white; border: none; border-radius: 6px; cursor: pointer;">Save Annotation</button>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    // Focus on the textarea
    setTimeout(() => {
      document.getElementById('annotationText').focus();
    }, 100);
    
    // Handle buttons
    document.getElementById('saveAnnotation').onclick = () => {
      const annotationText = document.getElementById('annotationText').value.trim();
      const tagsInput = document.getElementById('annotationTags').value.trim();
      const tags = tagsInput ? tagsInput.split(',').map(tag => tag.trim()).filter(tag => tag) : [];
      
      if (!annotationText) {
        alert('Please enter an annotation');
        return;
      }
      
      // Prepare data for API
      const annotationData = {
        ...imageInfo,
        annotation_text: annotationText,
        tags: tags
      };
      
      console.log('DEBUG: Saving image annotation:', annotationData);
      
      // Send to background script
      chrome.runtime.sendMessage({
        type: 'SAVE_IMAGE_ANNOTATION',
        data: annotationData
      }, (response) => {
        console.log('DEBUG: Save annotation response:', response);
        
        if (response && response.success) {
          this.showNotification('✅ Image annotation saved successfully!', 'success');
        } else {
          this.showNotification('❌ Failed to save annotation', 'error');
        }
        
        document.body.removeChild(modal);
      });
    };
    
    document.getElementById('cancelAnnotation').onclick = () => {
      document.body.removeChild(modal);
    };
    
    // Close on ESC key
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        document.body.removeChild(modal);
        document.removeEventListener('keydown', handleEsc);
      }
    };
    document.addEventListener('keydown', handleEsc);
  }

  getXPath(element) {
    if (element.id !== '') {
        return 'id("' + element.id + '")';
    }
    if (element === document.body) {
        return element.tagName;
    }

    let ix = 0;
    const siblings = element.parentNode.childNodes;
    for (let sibling of siblings) {
        if (sibling === element) {
            return this.getXPath(element.parentNode) + '/' + element.tagName + '[' + (ix + 1) + ']';
        }
        if (sibling.nodeType === 1 && sibling.tagName === element.tagName) {
            ix++;
        }
    }
  }

  getCssSelector(element) {
    if (element.id) {
        return '#' + element.id;
    }
    
    let path = [];
    while (element && element.nodeType === Node.ELEMENT_NODE) {
        let selector = element.nodeName.toLowerCase();
        if (element.id) {
            selector = '#' + element.id;
            path.unshift(selector);
            break;
        } else if (element.className) {
            selector += '.' + element.className.split(' ').join('.');
        }
        path.unshift(selector);
        element = element.parentNode;
    }
    return path.join(' > ');
  }

  getImageContext(img) {
    // Get surrounding text context (up to 200 characters)
    let context = '';
    const parent = img.parentElement;
    if (parent) {
      const text = parent.textContent || '';
      const imgIndex = text.indexOf(img.alt || '');
      const start = Math.max(0, imgIndex - 100);
      const end = Math.min(text.length, imgIndex + 100);
      context = text.substring(start, end).trim();
    }
    return context;
  }

  showSaveConfirmationDialog() {
    // Create modal dialog
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      z-index: 10000;
      min-width: 300px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;
    
    modal.innerHTML = `
      <h3 style="margin: 0 0 15px 0; color: #333;">Save AI Effects?</h3>
      <p style="margin: 0 0 20px 0; color: #666;">You have ${this.appliedEffects.size} AI effects on this page. Do you want to save them?</p>
      <div style="display: flex; gap: 10px; justify-content: flex-end;">
        <button id="saveYes" style="padding: 8px 16px; background: #4CAF50; color: white; border: none; border-radius: 4px; cursor: pointer;">Yes, Save</button>
        <button id="saveNo" style="padding: 8px 16px; background: #f44336; color: white; border: none; border-radius: 4px; cursor: pointer;">No, Don't Save</button>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    return new Promise((resolve) => {
      document.getElementById('saveYes').onclick = () => {
        document.body.removeChild(modal);
        resolve(true);
      };
      
      document.getElementById('saveNo').onclick = () => {
        document.body.removeChild(modal);
        resolve(false);
      };
    });
  }

  async saveEffectsToStorage() {
    const effectsData = Array.from(this.appliedEffects.entries()).map(([id, effect]) => ({
      id: id,
      elementId: effect.elementId,
      originalId: effect.originalId,
      effectType: effect.effectType,
      content: effect.content,
      timestamp: effect.timestamp,
      pageUrl: window.location.href
    }));
    
    // Create structured storage format
    const pageData = {
      pageUrl: window.location.href,
      pageContent: document.documentElement.outerHTML,
      createdIds: Array.from(this.appliedEffects.keys()),
      effects: effectsData.map(effect => [effect.elementId, effect.effectType, effect.content]),
      timestamp: Date.now()
    };
    
    console.log('DEBUG: Sending pageData to backend:', pageData);
    
    // Save to both local storage and backend
    chrome.storage.local.set({
      [`ai-effects-${window.location.href}`]: pageData
    });
    
    // Also save to backend database via background script
    try {
      console.log('DEBUG: Sending to background script due to CSP restrictions');
      const response = await chrome.runtime.sendMessage({
        type: 'SAVE_EFFECTS_TO_BACKEND',
        data: pageData
      });
      
      if (response && response.success) {
        console.log(`Saved ${effectsData.length} effects to backend:`, response);
      } else {
        console.error('Failed to save effects to backend:', response?.error);
      }
    } catch (error) {
      console.error('Error saving effects to backend:', error);
    }
  }

  // ===== SNAPSHOT MODE =====

  loadSnapshotEffects() {
    const effects = window.__AI_SNAPSHOT_EFFECTS__ || [];
    const date = window.__AI_SNAPSHOT_DATE__ ? new Date(window.__AI_SNAPSHOT_DATE__).toLocaleDateString() : 'unknown date';

    console.log(`[Snapshot] Re-applying ${effects.length} saved effects from ${date}`);
    this.showSnapshotBanner(date, effects.length);

    effects.forEach(effectTuple => {
      if (!Array.isArray(effectTuple) || effectTuple.length < 2) return;
      const [elementId, effectType, content] = effectTuple;

      // Find the element — IDs are guaranteed to exist in the snapshot HTML
      const element = document.querySelector(elementId) || document.getElementById(elementId.replace('#', ''));
      if (!element) {
        console.warn(`[Snapshot] Element not found: ${elementId}`);
        return;
      }

      const effectId = `ai-snapshot-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      this.appliedEffects.set(effectId, {
        id: effectId,
        elementId,
        effectType,
        content: content || '',
        timestamp: Date.now(),
        element,
        fromSnapshot: true
      });

      // Re-inject the visual effect
      try {
        switch (effectType) {
          case 'summarize':
          case 'summary':
            if (content) this.injectSummaryNearElement(content, element);
            break;
          case 'explain':
          case 'explanation':
            if (content) this.injectExplanationNearElement(content, element);
            break;
          case 'translate':
          case 'translation':
            if (content) this.injectTranslationNearElement(content, element);
            break;
          case 'highlight':
            element.classList.add('ai-highlight');
            element.setAttribute('data-ai-effect', 'highlight');
            break;
          case 'annotate':
          case 'annotation':
            if (content) this.injectAnnotationNearElement(content, element);
            break;
          case 'colorize':
            element.classList.add('ai-colorized');
            element.setAttribute('data-ai-effect', 'colorize');
            break;
        }
        element.setAttribute('data-ai-effect-id', effectId);
      } catch (err) {
        console.warn(`[Snapshot] Failed to re-apply ${effectType} on ${elementId}:`, err);
      }
    });

    if (effects.length > 0) {
      this.showNotification(`✅ ${effects.length} saved effects restored`, 'success', 4000);
    }
  }

  showSnapshotBanner(date, effectCount) {
    const banner = document.createElement('div');
    banner.id = 'ai-snapshot-banner';
    banner.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      z-index: 2147483647;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      color: #e2e8f0;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 13px;
      box-shadow: 0 2px 12px rgba(0,0,0,0.4);
    `;
    banner.innerHTML = `
      <span>
        📄 <strong>Local Snapshot</strong> — saved on <strong>${date}</strong>
        &nbsp;·&nbsp; ${effectCount} effect${effectCount !== 1 ? 's' : ''} restored
        &nbsp;·&nbsp; <a href="${window.__AI_ORIGINAL_URL__ || '#'}" style="color:#63b3ed;text-decoration:none;" title="Open live page">🌐 View live page</a>
      </span>
      <button onclick="document.getElementById('ai-snapshot-banner').remove()" style="
        background:none;border:none;color:#a0aec0;cursor:pointer;font-size:18px;padding:0 4px;line-height:1;
      ">✕</button>
    `;
    document.body.insertBefore(banner, document.body.firstChild);
    // Push body content down so nothing is hidden behind banner
    document.body.style.marginTop = (document.body.style.marginTop
      ? parseInt(document.body.style.marginTop) + 44 : 44) + 'px';
  }

  async loadEffectsFromStorage() {
    // Load from local storage
    const key = `ai-effects-${window.location.href}`;
    chrome.storage.local.get([key], async (result) => {
      const pageData = result[key];
      let localEffectsLoaded = 0;
      let backendEffectsLoaded = 0;
      
      if (pageData && Array.isArray(pageData.effects)) {
        console.log(`Loading ${pageData.effects.length} saved effects from local storage`);
        
        pageData.effects.forEach(effectTuple => {
          // effectTuple should be [elementId, effectType, content]
          if (!Array.isArray(effectTuple) || effectTuple.length < 2) return;
          
          const elementId = effectTuple[0];
          const effectType = effectTuple[1];
          const content = effectTuple[2] || '';
          
          // Find element in live DOM
          const element = document.querySelector(elementId) || document.getElementById(elementId);
          if (element && !element.hasAttribute('data-ai-effect-id')) {
            const effectId = `ai-effect-loaded-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            
            // Register in our internal map
            this.appliedEffects.set(effectId, {
              id: effectId,
              elementId: elementId,
              effectType: effectType,
              content: content,
              timestamp: Date.now(),
              element: element
            });
            
            element.setAttribute('data-ai-effect', effectType);
            element.setAttribute('data-ai-effect-id', effectId);
            
            // Apply the effect
            const selectedText = element.textContent.trim();
            
            try {
              switch (effectType) {
                case 'highlight':
                  element.classList.add('ai-highlight');
                  break;
                case 'summarize':
                  this.injectSummaryNearElement(content, element);
                  break;
                case 'explain':
                  this.injectExplanationNearElement(content, element, selectedText);
                  break;
                case 'translate':
                  this.injectTranslationNearElement(content, element);
                  break;
                case 'colorize':
                  element.classList.add('ai-colorize');
                  break;
                default:
                  console.warn('Unknown effect type:', effectType);
              }
              localEffectsLoaded++;
            } catch (error) {
              console.error('Error applying loaded effect:', error);
            }
          }
        });
        
        console.log(`Successfully loaded ${localEffectsLoaded} effects from local storage`);
      } else if (Array.isArray(pageData)) {
        console.warn('Old format detected. Clearing storage to prevent errors.');
        chrome.storage.local.remove(key);
      }
      
      // Also try to load from backend for cross-device sync
      backendEffectsLoaded = await this.loadEffectsFromBackend();
      
      // Show completion notification for continue working mode
      if (this.isContinueWorking) {
        const totalLoaded = localEffectsLoaded + backendEffectsLoaded;
        if (totalLoaded > 0) {
          this.showNotification(`✅ Successfully loaded ${totalLoaded} effects! You can continue working.`, 'success', 4000);
        } else {
          this.showNotification('ℹ️ No saved effects found for this page. Start creating new ones!', 'info', 3000);
        }
      }
    });
  }

  async loadEffectsFromBackend() {
    try {
      const token = await this.getStoredToken();
      if (!token) return 0;

      // Route through background script to avoid CSP violations
      const result = await chrome.runtime.sendMessage({
        type: 'API_REQUEST',
        data: {
          endpoint: `/api/user/effects?page_url=${encodeURIComponent(window.location.href)}`,
          userToken: token
        }
      });

      if (!result || !result.success) {
        console.log('Failed to load effects from backend:', result?.error);
        return 0;
      }

      const data = result.data;
      if (data && data.data && data.data.length > 0) {
        console.log(`Loading ${data.data.length} effects from backend`);
        
        const pageEffects = data.data.find(effect => effect.page_url === window.location.href);
        if (pageEffects && pageEffects.effects) {
          let backendEffectsLoaded = 0;
          
          pageEffects.effects.forEach(effectData => {
            if (!Array.isArray(effectData) || effectData.length < 2) return;
            
            const elementId = effectData[0];
            const effectType = effectData[1];
            const content = effectData[2] || '';
            
            const element = document.querySelector(elementId) || document.getElementById(elementId);
            if (element && !element.hasAttribute('data-ai-effect-id')) {
              const effectId = `ai-effect-backend-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
              
              this.appliedEffects.set(effectId, {
                id: effectId,
                elementId: elementId,
                effectType: effectType,
                content: content,
                timestamp: Date.now(),
                element: element,
                fromBackend: true
              });
              
              element.setAttribute('data-ai-effect', effectType);
              element.setAttribute('data-ai-effect-id', effectId);
              
              // Apply the effect
              const selectedText = element.textContent.trim();
              
              try {
                switch (effectType) {
                  case 'highlight':
                    element.classList.add('ai-highlight');
                    break;
                  case 'summarize':
                    this.injectSummaryNearElement(content, element);
                    break;
                  case 'explain':
                    this.injectExplanationNearElement(content, element, selectedText);
                    break;
                  case 'translate':
                    this.injectTranslationNearElement(content, element);
                    break;
                  case 'colorize':
                    element.classList.add('ai-colorize');
                    break;
                  default:
                    console.warn('Unknown effect type:', effectType);
                }
                backendEffectsLoaded++;
              } catch (error) {
                console.error('Error applying backend effect:', error);
              }
            }
          });
          
          console.log(`Successfully loaded ${backendEffectsLoaded} effects from backend`);
          return backendEffectsLoaded;
        }
      }
      return 0;
    } catch (error) {
      console.error('Error loading effects from backend:', error);
      return 0;
    }
  }

  setupAutoSave() {
    // Auto-save every 30 seconds
    setInterval(() => {
      if (this.appliedEffects.size > 0) {
        this.saveEffectsToStorage();
      }
    }, 30000);
    
    // Debounced MutationObserver — saves at most once per 2 seconds
    let saveTimer = null;
    const observer = new MutationObserver(() => {
      if (this.appliedEffects.size > 0) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => this.saveEffectsToStorage(), 2000);
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false,
      characterData: false
    });
  }

  // ===== FORM FIELD EXTRACTION (for RAG auto-fill) =====
  extractPageFields() {
    const fields = {};
    const inputs = document.querySelectorAll('input, select, textarea');
    inputs.forEach((el, index) => {
      if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button') return;
      // Determine a human-readable label
      let label = '';
      if (el.id) {
        const labelEl = document.querySelector(`label[for="${el.id}"]`);
        if (labelEl) label = labelEl.textContent.trim();
      }
      if (!label) label = el.placeholder || el.name || el.getAttribute('aria-label') || `field_${index}`;
      // Build a reliable CSS selector
      let selector = '';
      if (el.id) selector = `#${el.id}`;
      else if (el.name) selector = `${el.tagName.toLowerCase()}[name="${el.name}"]`;
      else selector = `${el.tagName.toLowerCase()}:nth-of-type(${index + 1})`;
      fields[label.toLowerCase().replace(/\s+/g, '_')] = selector;
    });
    return fields;
  }

  generateUniqueIdentifier(element) {
    // Generate a unique identifier for an element that can be found later
    if (element.id) {
      return `#${element.id}`;
    }
    
    // Create a unique data attribute if no ID exists
    const uniqueId = `ai-element-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    element.setAttribute('data-ai-id', uniqueId);
    
    return `[data-ai-id="${uniqueId}"]`;
  }

  // ===== DRAWING FUNCTIONALITY =====
  initializeDrawing() {
    this.createDrawingCanvas();
    this.createDrawingPanel();
    this.setupDrawingEvents();
  }

  createDrawingCanvas() {
    // Create a transparent canvas overlay for drawing that covers entire viewport
    this.drawingCanvas = document.createElement('canvas');
    this.drawingCanvas.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 999999;
      background: transparent;
    `;
    this.drawingCanvas.id = 'ai-drawing-canvas';
    document.body.appendChild(this.drawingCanvas);
    
    this.drawingContext = this.drawingCanvas.getContext('2d');
    this.resizeCanvas();
    
    // Resize canvas when window resizes and scroll position changes
    window.addEventListener('resize', () => this.resizeCanvas());
    window.addEventListener('scroll', () => this.handleScroll());
  }

  resizeCanvas() {
    this.drawingCanvas.width = window.innerWidth;
    this.drawingCanvas.height = window.innerHeight;
    this.redrawAllPaths();
  }

  handleScroll() {
    // Store current scroll position to adjust drawing coordinates
    this.scrollX = window.scrollX || window.pageXOffset;
    this.scrollY = window.scrollY || window.pageYOffset;
  }

  createDrawingPanel() {
    // Never inject the drawing panel on the NeuralBrowse web app itself
    if (window.location.hostname === 'localhost' && window.location.port === '8001') return;
    if (window.location.href.includes('localhost:8001')) return;

    this.drawingPanel = document.createElement('div');
    this.drawingPanel.id = 'ai-drawing-panel';
    this.drawingPanel.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: rgba(13, 13, 26, 0.92);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(99, 102, 241, 0.25);
      border-radius: 16px;
      padding: 14px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04);
      z-index: 1000000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 12px;
      width: 224px;
      transition: all 0.25s cubic-bezier(.4,0,.2,1);
      color: #e2e2f0;
    `;

    this.drawingPanel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <div style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:13px;color:#c4c4e0">
          <span style="font-size:16px">🖊️</span> Drawing
        </div>
        <button id="draw-minimize" style="
          background:rgba(255,255,255,0.07);border:none;color:#7878a0;
          width:24px;height:24px;border-radius:6px;cursor:pointer;
          font-size:12px;display:flex;align-items:center;justify-content:center;
          transition:all .15s
        " onmouseover="this.style.background='rgba(255,255,255,0.14)'" onmouseout="this.style.background='rgba(255,255,255,0.07)'">−</button>
      </div>

      <div id="draw-controls">
        <!-- Mode row -->
        <div style="display:flex;gap:6px;margin-bottom:10px">
          <button id="draw-toggle" style="
            flex:1;padding:7px 0;background:linear-gradient(135deg,#6366f1,#8b5cf6);
            color:#fff;border:none;border-radius:9px;cursor:pointer;
            font-size:12px;font-weight:600;
            box-shadow:0 2px 10px rgba(99,102,241,.4);
            transition:all .18s
          ">✏️ Draw</button>
          <button id="draw-clear" style="
            flex:1;padding:7px 0;background:rgba(239,68,68,0.15);
            color:#f87171;border:1px solid rgba(239,68,68,0.3);
            border-radius:9px;cursor:pointer;font-size:12px;font-weight:600;
            transition:all .18s
          ">🗑️ Clear</button>
        </div>

        <!-- Tool pills -->
        <div style="display:flex;gap:4px;margin-bottom:10px">
          <button class="nb-tool-btn" data-tool="pencil" style="
            flex:1;padding:5px 0;background:rgba(99,102,241,0.2);
            border:1px solid rgba(99,102,241,0.5);color:#a5b4fc;
            border-radius:7px;cursor:pointer;font-size:11px;
            transition:all .15s
          ">✏️</button>
          <button class="nb-tool-btn" data-tool="marker" style="
            flex:1;padding:5px 0;background:rgba(255,255,255,0.05);
            border:1px solid rgba(255,255,255,0.1);color:#9090b0;
            border-radius:7px;cursor:pointer;font-size:11px;
            transition:all .15s
          ">🖍️</button>
          <button class="nb-tool-btn" data-tool="highlighter" style="
            flex:1;padding:5px 0;background:rgba(255,255,255,0.05);
            border:1px solid rgba(255,255,255,0.1);color:#9090b0;
            border-radius:7px;cursor:pointer;font-size:11px;
            transition:all .15s
          ">🖌️</button>
          <button class="nb-tool-btn" data-tool="eraser" style="
            flex:1;padding:5px 0;background:rgba(255,255,255,0.05);
            border:1px solid rgba(255,255,255,0.1);color:#9090b0;
            border-radius:7px;cursor:pointer;font-size:11px;
            transition:all .15s
          ">🧹</button>
        </div>

        <!-- Color row -->
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px">
          <input type="color" id="draw-color" value="#6366f1" style="
            width:30px;height:26px;border:none;border-radius:6px;
            cursor:pointer;background:transparent;padding:0
          ">
          <div style="display:flex;gap:4px">
            <button class="color-preset" data-color="#ef4444" style="width:18px;height:18px;background:#ef4444;border:2px solid transparent;border-radius:50%;cursor:pointer;transition:all .15s"></button>
            <button class="color-preset" data-color="#f97316" style="width:18px;height:18px;background:#f97316;border:2px solid transparent;border-radius:50%;cursor:pointer;transition:all .15s"></button>
            <button class="color-preset" data-color="#eab308" style="width:18px;height:18px;background:#eab308;border:2px solid transparent;border-radius:50%;cursor:pointer;transition:all .15s"></button>
            <button class="color-preset" data-color="#10b981" style="width:18px;height:18px;background:#10b981;border:2px solid transparent;border-radius:50%;cursor:pointer;transition:all .15s"></button>
            <button class="color-preset" data-color="#6366f1" style="width:18px;height:18px;background:#6366f1;border:2px solid transparent;border-radius:50%;cursor:pointer;transition:all .15s"></button>
            <button class="color-preset" data-color="#ffffff" style="width:18px;height:18px;background:#fff;border:2px solid rgba(255,255,255,0.3);border-radius:50%;cursor:pointer;transition:all .15s"></button>
          </div>
        </div>

        <!-- Size row -->
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
          <span style="color:#5c5c80;font-size:11px;white-space:nowrap">Size</span>
          <input type="range" id="draw-size" min="1" max="20" value="2" style="
            flex:1;height:4px;accent-color:#6366f1;cursor:pointer
          ">
          <span id="size-display" style="color:#818cf8;font-size:11px;min-width:20px;text-align:right">2px</span>
        </div>

        <!-- Save -->
        <button id="draw-save" style="
          width:100%;padding:8px 0;
          background:linear-gradient(135deg,#10b981,#059669);
          color:#fff;border:none;border-radius:9px;cursor:pointer;
          font-size:12px;font-weight:600;
          box-shadow:0 2px 10px rgba(16,185,129,.35);
          transition:all .18s
        ">💾 Save Drawing</button>
      </div>
    `;

    document.body.appendChild(this.drawingPanel);
    this.setupDrawingPanelEvents();
  }

  setupDrawingPanelEvents() {
    // Minimize/Maximize panel
    const minimizeBtn = document.getElementById('draw-minimize');
    const controls = document.getElementById('draw-controls');
    let isMinimized = false;

    minimizeBtn.addEventListener('click', () => {
      isMinimized = !isMinimized;
      if (isMinimized) {
        controls.style.display = 'none';
        minimizeBtn.textContent = '+';
        this.drawingPanel.style.width = 'auto';
      } else {
        controls.style.display = 'block';
        minimizeBtn.textContent = '−';
        this.drawingPanel.style.width = '224px';
      }
    });

    // Toggle drawing mode
    document.getElementById('draw-toggle').addEventListener('click', () => {
      this.toggleDrawingMode();
    });

    // Clear canvas
    document.getElementById('draw-clear').addEventListener('click', () => {
      this.clearCanvas();
    });

    // Tool pill buttons (replaces select)
    document.querySelectorAll('.nb-tool-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.currentDrawingTool = btn.dataset.tool;
        this.updateDrawingStyle();
        // Highlight active
        document.querySelectorAll('.nb-tool-btn').forEach(b => {
          b.style.background = 'rgba(255,255,255,0.05)';
          b.style.borderColor = 'rgba(255,255,255,0.1)';
          b.style.color = '#9090b0';
        });
        btn.style.background = 'rgba(99,102,241,0.2)';
        btn.style.borderColor = 'rgba(99,102,241,0.5)';
        btn.style.color = '#a5b4fc';
      });
    });

    // Color picker
    document.getElementById('draw-color').addEventListener('input', e => {
      this.currentColor = e.target.value;
    });

    // Color presets
    document.querySelectorAll('.color-preset').forEach(btn => {
      btn.addEventListener('click', e => {
        this.currentColor = e.target.dataset.color;
        document.getElementById('draw-color').value = this.currentColor;
        // Ring on selected swatch
        document.querySelectorAll('.color-preset').forEach(b => b.style.borderColor = 'transparent');
        e.target.style.borderColor = '#fff';
      });
    });

    // Size slider
    const sizeSlider = document.getElementById('draw-size');
    const sizeDisplay = document.getElementById('size-display');
    sizeSlider.addEventListener('input', e => {
      this.currentLineWidth = parseInt(e.target.value);
      sizeDisplay.textContent = this.currentLineWidth + 'px';
    });

    // Save
    document.getElementById('draw-save').addEventListener('click', () => {
      this.saveDrawing();
    });
  }

  setupDrawingEvents() {
    // Mouse events for drawing
    document.addEventListener('mousedown', (e) => this.startDrawing(e));
    document.addEventListener('mousemove', (e) => this.draw(e));
    document.addEventListener('mouseup', () => this.stopDrawing());
    document.addEventListener('mouseout', () => this.stopDrawing());

    // Touch events for mobile
    document.addEventListener('touchstart', (e) => this.startDrawing(e.touches[0]));
    document.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this.draw(e.touches[0]);
    });
    document.addEventListener('touchend', () => this.stopDrawing());
  }

  toggleDrawingPanel() {
    if (this.drawingPanel) {
      const isVisible = this.drawingPanel.style.display !== 'none';
      this.drawingPanel.style.display = isVisible ? 'none' : 'block';
      
      // Show notification
      const message = isVisible ? 'Drawing panel hidden' : 'Drawing panel shown (Ctrl+Shift+D to toggle)';
      this.showNotification(message, 'info');
    }
  }

  toggleDrawingMode() {
    this.isDrawing = !this.isDrawing;
    const toggleBtn = document.getElementById('draw-toggle');
    
    if (this.isDrawing) {
      this.drawingCanvas.style.pointerEvents = 'auto';
      toggleBtn.textContent = '🚫 Stop';
      toggleBtn.style.background = '#dc3545';
      document.body.style.cursor = 'crosshair';
    } else {
      this.drawingCanvas.style.pointerEvents = 'none';
      toggleBtn.textContent = '✏️ Draw';
      toggleBtn.style.background = '#007cba';
      document.body.style.cursor = 'default';
    }
  }

  startDrawing(e) {
    if (!this.isDrawing) return;
    
    this.currentPath = [];
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;
    
    // Store in document-space so drawings stay anchored when scrolling
    const point = {
      x: e.clientX + scrollX,
      y: e.clientY + scrollY,
      color: this.currentColor,
      lineWidth: this.currentLineWidth,
      tool: this.currentDrawingTool
    };
    this.currentPath.push(point);
    
    this.drawingContext.beginPath();
    this.drawingContext.moveTo(e.clientX, e.clientY); // render at viewport position
    this.updateDrawingStyle();
  }

  draw(e) {
    if (!this.isDrawing || this.currentPath.length === 0) return;
    
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;
    
    // Store in document-space
    const point = {
      x: e.clientX + scrollX,
      y: e.clientY + scrollY,
      color: this.currentColor,
      lineWidth: this.currentLineWidth,
      tool: this.currentDrawingTool
    };
    this.currentPath.push(point);
    
    // Render at viewport position
    this.drawingContext.lineTo(e.clientX, e.clientY);
    this.drawingContext.stroke();
  }

  stopDrawing() {
    if (this.currentPath.length > 0) {
      this.drawingData.push([...this.currentPath]);
      this.currentPath = [];
    }
  }

  updateDrawingStyle() {
    this.drawingContext.strokeStyle = this.currentColor;
    this.drawingContext.lineWidth = this.currentLineWidth;
    this.drawingContext.lineCap = 'round';
    this.drawingContext.lineJoin = 'round';
    
    // Adjust style based on tool
    switch (this.currentDrawingTool) {
      case 'marker':
        this.drawingContext.globalAlpha = 0.6;
        this.drawingContext.lineWidth = this.currentLineWidth * 2;
        this.drawingContext.globalCompositeOperation = 'source-over';
        break;
      case 'highlighter':
        this.drawingContext.globalAlpha = 0.2; // More transparent highlighter
        this.drawingContext.lineWidth = this.currentLineWidth * 4;
        this.drawingContext.globalCompositeOperation = 'source-over';
        break;
      case 'eraser':
        this.drawingContext.globalCompositeOperation = 'destination-out';
        this.drawingContext.globalAlpha = 1;
        break;
      default:
        this.drawingContext.globalAlpha = 1;
        this.drawingContext.globalCompositeOperation = 'source-over';
    }
  }

  clearCanvas() {
    this.drawingContext.clearRect(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
    this.drawingData = [];
  }

  redrawAllPaths() {
    this.drawingContext.clearRect(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
    
    // Points stored in document-space; subtract current scroll to get viewport position
    const currentScrollX = window.scrollX || window.pageXOffset;
    const currentScrollY = window.scrollY || window.pageYOffset;
    
    this.drawingData.forEach(path => {
      if (path.length === 0) return;
      
      const firstPoint = path[0];
      this.drawingContext.beginPath();
      this.drawingContext.moveTo(firstPoint.x - currentScrollX, firstPoint.y - currentScrollY);
      
      for (let i = 1; i < path.length; i++) {
        const point = path[i];
        this.drawingContext.strokeStyle = point.color;
        this.drawingContext.lineWidth = point.lineWidth;
        
        if (point.tool === 'marker') {
          this.drawingContext.globalAlpha = 0.6;
        } else if (point.tool === 'highlighter') {
          this.drawingContext.globalAlpha = 0.2;
        } else {
          this.drawingContext.globalAlpha = 1;
        }
        
        this.drawingContext.globalCompositeOperation = point.tool === 'eraser' ? 'destination-out' : 'source-over';
        this.drawingContext.lineCap = 'round';
        this.drawingContext.lineJoin = 'round';
        
        // Convert document-space → viewport-space for rendering
        this.drawingContext.lineTo(point.x - currentScrollX, point.y - currentScrollY);
        this.drawingContext.stroke();
      }
    });
    
    this.updateDrawingStyle();
  }

  async saveDrawing() {
    try {
      // Convert canvas to image
      const imageData = this.drawingCanvas.toDataURL('image/png');
      
      // Create drawing effect data
      const drawingEffect = {
        id: `ai-drawing-${Date.now()}`,
        type: 'drawing',
        imageData: imageData,
        paths: this.drawingData,
        timestamp: Date.now()
      };
      
      // Save as an effect
      this.appliedEffects.set(drawingEffect.id, {
        elementId: drawingEffect.id,
        effectType: 'drawing',
        content: drawingEffect,
        timestamp: Date.now()
      });
      
      // Save to storage
      await this.saveEffectsToStorage();
      
      alert('Drawing saved successfully! 💾');
    } catch (error) {
      console.error('Error saving drawing:', error);
      alert('Failed to save drawing. Please try again.');
    }
  }
}

// Initialize content script manager
new ContentScriptManager();
