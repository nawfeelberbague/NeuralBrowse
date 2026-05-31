// AI Assistant Toolbar Component
const { useState, useEffect } = React;

function Toolbar() {
  const [isVisible, setIsVisible] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    // Register toolbar with content script manager
    window.aiAssistantToolbar = {
      toggle: () => setIsVisible(!isVisible),
      showProcessing: () => setIsProcessing(true),
      hideProcessing: () => setIsProcessing(false)
    };
  }, [isVisible]);

  const handleAction = (action) => {
    if (isProcessing) return;

    const selectedText = window.getSelection().toString();
    
    chrome.runtime.sendMessage({
      type: 'EXECUTE_TASK',
      data: {
        action: action,
        selectedText: selectedText,
        pageUrl: window.location.href
      }
    });
  };

  const handleCustomPrompt = () => {
    const prompt = prompt('What would you like to do with this page?');
    if (prompt) {
      handleAction('custom_prompt');
    }
  };

  if (!isVisible) return null;

  return React.createElement('div', {
    className: 'ai-toolbar ai-assistant-component'
  }, [
    // Header
    React.createElement('div', {
      key: 'header',
      style: {
        fontWeight: '600',
        marginBottom: '8px',
        textAlign: 'center',
        borderBottom: '1px solid #eee',
        paddingBottom: '8px'
      }
    }, 'AI Assistant'),

    // Action buttons
    React.createElement('button', {
      key: 'summarize',
      className: 'ai-toolbar-button',
      onClick: () => handleAction('summarize'),
      disabled: isProcessing
    }, '📝 Summarize'),

    React.createElement('button', {
      key: 'explain',
      className: 'ai-toolbar-button',
      onClick: () => handleAction('explain'),
      disabled: isProcessing
    }, '💡 Explain'),

    React.createElement('button', {
      key: 'translate',
      className: 'ai-toolbar-button',
      onClick: () => handleAction('translate'),
      disabled: isProcessing
    }, '🌐 Translate'),

    React.createElement('button', {
      key: 'highlight',
      className: 'ai-toolbar-button',
      onClick: () => handleAction('highlight'),
      disabled: isProcessing
    }, '🖍️ Highlight'),

    React.createElement('button', {
      key: 'remove',
      className: 'ai-toolbar-button',
      onClick: () => handleAction('remove_elements'),
      disabled: isProcessing
    }, '🗑️ Remove Elements'),

    React.createElement('button', {
      key: 'custom',
      className: 'ai-toolbar-button',
      onClick: handleCustomPrompt,
      disabled: isProcessing,
      style: {
        background: '#28a745',
        marginTop: '8px',
        borderTop: '1px solid #eee',
        paddingTop: '8px'
      }
    }, '💬 Custom Prompt'),

    // Processing indicator
    isProcessing && React.createElement('div', {
      key: 'processing',
      style: {
        textAlign: 'center',
        fontSize: '12px',
        color: '#666',
        marginTop: '8px'
      }
    }, 'Processing...')
  ]);
}

// Render toolbar in shadow DOM
function renderToolbar() {
  const container = document.querySelector('#ai-assistant-container');
  if (container) {
    const toolbarRoot = document.createElement('div');
    toolbarRoot.id = 'ai-toolbar-root';
    container.appendChild(toolbarRoot);
    
    ReactDOM.render(React.createElement(Toolbar), toolbarRoot);
  }
}

// Auto-render when script loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', renderToolbar);
} else {
  renderToolbar();
}
