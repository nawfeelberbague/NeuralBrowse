// AI Assistant Side Panel Component
const { useState, useEffect } = React;

function SidePanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [content, setContent] = useState({
    summary: '',
    highlights: [],
    annotations: [],
    translations: [],
    explanations: []
  });
  const [activeTab, setActiveTab] = useState('summary');

  useEffect(() => {
    // Register side panel with content script manager
    window.aiAssistantSidePanel = {
      toggle: () => setIsOpen(!isOpen),
      updateContent: (type, data) => {
        setContent(prev => ({
          ...prev,
          [type]: data
        }));
        setActiveTab(type);
        setIsOpen(true);
      },
      isOpen: () => isOpen
    };
  }, [isOpen]);

  const handleClose = () => {
    setIsOpen(false);
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'summary':
        return content.summary ? (
          React.createElement('div', {
            className: 'ai-side-panel-section'
          }, [
            React.createElement('h3', { key: 'title' }, 'Summary'),
            React.createElement('p', { 
              key: 'content',
              dangerouslySetInnerHTML: { __html: content.summary }
            })
          ])
        ) : (
          React.createElement('div', {
            className: 'ai-side-panel-section',
            style: { textAlign: 'center', color: '#999' }
          }, 'No summary available')
        );

      case 'highlights':
        return content.highlights.length > 0 ? (
          React.createElement('div', {
            className: 'ai-side-panel-section'
          }, [
            React.createElement('h3', { key: 'title' }, 'Highlights'),
            ...content.highlights.map((highlight, index) =>
              React.createElement('div', {
                key: index,
                style: {
                  background: '#fff3cd',
                  padding: '8px',
                  margin: '4px 0',
                  borderRadius: '4px',
                  fontSize: '12px'
                }
              }, highlight)
            )
          ])
        ) : (
          React.createElement('div', {
            className: 'ai-side-panel-section',
            style: { textAlign: 'center', color: '#999' }
          }, 'No highlights available')
        );

      case 'annotations':
        return content.annotations.length > 0 ? (
          React.createElement('div', {
            className: 'ai-side-panel-section'
          }, [
            React.createElement('h3', { key: 'title' }, 'Annotations'),
            ...content.annotations.map((annotation, index) =>
              React.createElement('div', {
                key: index,
                style: {
                  border: '1px solid #ddd',
                  padding: '8px',
                  margin: '4px 0',
                  borderRadius: '4px'
                }
              }, [
                React.createElement('div', {
                  key: 'text',
                  style: { fontWeight: '600', fontSize: '12px' }
                }, annotation.text),
                React.createElement('div', {
                  key: 'note',
                  style: { fontSize: '11px', color: '#666', marginTop: '4px' }
                }, annotation.note)
              ])
            )
          ])
        ) : (
          React.createElement('div', {
            className: 'ai-side-panel-section',
            style: { textAlign: 'center', color: '#999' }
          }, 'No annotations available')
        );

      case 'translations':
        return content.translations.length > 0 ? (
          React.createElement('div', {
            className: 'ai-side-panel-section'
          }, [
            React.createElement('h3', { key: 'title' }, 'Translations'),
            ...content.translations.map((translation, index) =>
              React.createElement('div', {
                key: index,
                style: {
                  border: '1px solid #ddd',
                  padding: '8px',
                  margin: '4px 0',
                  borderRadius: '4px'
                }
              }, [
                React.createElement('div', {
                  key: 'original',
                  style: { fontSize: '11px', color: '#666', marginBottom: '4px' }
                }, `"${translation.original}"`),
                React.createElement('div', {
                  key: 'translated',
                  style: { fontWeight: '600', fontSize: '12px' }
                }, translation.translated),
                React.createElement('div', {
                  key: 'language',
                  style: { fontSize: '10px', color: '#999', marginTop: '4px' }
                }, `→ ${translation.language}`)
              ])
            )
          ])
        ) : (
          React.createElement('div', {
            className: 'ai-side-panel-section',
            style: { textAlign: 'center', color: '#999' }
          }, 'No translations available')
        );

      case 'explanations':
        return content.explanations.length > 0 ? (
          React.createElement('div', {
            className: 'ai-side-panel-section'
          }, [
            React.createElement('h3', { key: 'title' }, 'Explanations'),
            ...content.explanations.map((explanation, index) =>
              React.createElement('div', {
                key: index,
                style: {
                  background: '#e7f3ff',
                  padding: '8px',
                  margin: '4px 0',
                  borderRadius: '4px',
                  fontSize: '12px'
                }
              }, [
                React.createElement('div', {
                  key: 'term',
                  style: { fontWeight: '600', marginBottom: '4px' }
                }, explanation.term),
                React.createElement('div', {
                  key: 'explanation',
                  style: { lineHeight: '1.4' }
                }, explanation.explanation)
              ])
            )
          ])
        ) : (
          React.createElement('div', {
            className: 'ai-side-panel-section',
            style: { textAlign: 'center', color: '#999' }
          }, 'No explanations available')
        );

      default:
        return null;
    }
  };

  if (!isOpen) return null;

  return React.createElement('div', {
    className: 'ai-side-panel ai-assistant-component open'
  }, [
    // Header
    React.createElement('div', {
      key: 'header',
      className: 'ai-side-panel-header'
    }, [
      React.createElement('h2', {
        key: 'title',
        className: 'ai-side-panel-title'
      }, 'AI Assistant'),
      React.createElement('button', {
        key: 'close',
        className: 'ai-side-panel-close',
        onClick: handleClose
      }, '×')
    ]),

    // Tabs
    React.createElement('div', {
      key: 'tabs',
      style: {
        display: 'flex',
        borderBottom: '1px solid #ddd',
        background: '#f8f9fa'
      }
    }, [
      React.createElement('button', {
        key: 'summary-tab',
        style: {
          flex: 1,
          padding: '12px 8px',
          border: 'none',
          background: activeTab === 'summary' ? '#007bff' : 'transparent',
          color: activeTab === 'summary' ? 'white' : '#666',
          fontSize: '12px',
          cursor: 'pointer'
        },
        onClick: () => setActiveTab('summary')
      }, 'Summary'),

      React.createElement('button', {
        key: 'highlights-tab',
        style: {
          flex: 1,
          padding: '12px 8px',
          border: 'none',
          background: activeTab === 'highlights' ? '#007bff' : 'transparent',
          color: activeTab === 'highlights' ? 'white' : '#666',
          fontSize: '12px',
          cursor: 'pointer'
        },
        onClick: () => setActiveTab('highlights')
      }, 'Highlights'),

      React.createElement('button', {
        key: 'annotations-tab',
        style: {
          flex: 1,
          padding: '12px 8px',
          border: 'none',
          background: activeTab === 'annotations' ? '#007bff' : 'transparent',
          color: activeTab === 'annotations' ? 'white' : '#666',
          fontSize: '12px',
          cursor: 'pointer'
        },
        onClick: () => setActiveTab('annotations')
      }, 'Notes'),

      React.createElement('button', {
        key: 'translations-tab',
        style: {
          flex: 1,
          padding: '12px 8px',
          border: 'none',
          background: activeTab === 'translations' ? '#007bff' : 'transparent',
          color: activeTab === 'translations' ? 'white' : '#666',
          fontSize: '12px',
          cursor: 'pointer'
        },
        onClick: () => setActiveTab('translations')
      }, 'Translate')
    ]),

    // Content
    React.createElement('div', {
      key: 'content',
      className: 'ai-side-panel-content'
    }, renderTabContent()),

    // Footer actions
    React.createElement('div', {
      key: 'footer',
      style: {
        padding: '12px',
        borderTop: '1px solid #ddd',
        background: '#f8f9fa'
      }
    }, [
      React.createElement('button', {
        key: 'export',
        style: {
          background: '#28a745',
          color: 'white',
          border: 'none',
          padding: '6px 12px',
          borderRadius: '4px',
          fontSize: '12px',
          cursor: 'pointer',
          marginRight: '8px'
        },
        onClick: () => {
          // Export functionality
          const exportData = {
            url: window.location.href,
            timestamp: Date.now(),
            content: content
          };
          const blob = new Blob([JSON.stringify(exportData, null, 2)], {
            type: 'application/json'
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `ai-assistant-export-${Date.now()}.json`;
          a.click();
        }
      }, '📥 Export'),

      React.createElement('button', {
        key: 'clear',
        style: {
          background: '#dc3545',
          color: 'white',
          border: 'none',
          padding: '6px 12px',
          borderRadius: '4px',
          fontSize: '12px',
          cursor: 'pointer'
        },
        onClick: () => {
          setContent({
            summary: '',
            highlights: [],
            annotations: [],
            translations: [],
            explanations: []
          });
        }
      }, '🗑️ Clear')
    ])
  ]);
}

// Render side panel in shadow DOM
function renderSidePanel() {
  const container = document.querySelector('#ai-assistant-container');
  if (container) {
    const sidePanelRoot = document.createElement('div');
    sidePanelRoot.id = 'ai-side-panel-root';
    container.appendChild(sidePanelRoot);
    
    ReactDOM.render(React.createElement(SidePanel), sidePanelRoot);
  }
}

// Auto-render when script loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', renderSidePanel);
} else {
  renderSidePanel();
}
