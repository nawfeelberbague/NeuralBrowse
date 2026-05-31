<<<<<<< HEAD
Project of NAwfel, details to be added later ...
=======
# AI Web Assistant Browser Extension

A comprehensive AI-powered browser extension for web task automation and knowledge management, built on top of the existing llm_scrapper project.

## 🚀 Features

### Core Functionality
- **Natural Language Processing**: Users can express needs in natural language prompts
- **Intention Extraction**: AI parses prompts to extract task type, target, and parameters
- **Task Execution**: DOM operations, backend/LLM operations, and automation
- **UI Injection**: React components injected into pages (toolbar, side panel, inline buttons)
- **Persistence**: All operations, components, and content stored in database

### Available Tasks
- 📝 **Summarize**: Generate summaries of pages, sections, or selections
- 💡 **Explain**: Inject AI-generated explanations inline
- 🌐 **Translate**: Translate content to different languages
- 🖍️ **Highlight**: Mark important text or elements
- 🗑️ **Remove Elements**: Hide ads, comments, or unwanted sections
- 📊 **Extract Information**: Capture text, images, metadata
- 🎯 **Annotate**: Add notes, comments, or tags
- ⚙️ **Adjust Style**: Modify fonts, colors, spacing for accessibility
- 🤖 **Automate Tasks**: Trigger repetitive actions, form filling

## 📁 Project Structure

```
llm_scrapper/
├── extension/                 # Browser extension
│   ├── manifest.json         # Extension manifest
│   ├── background.js         # Service worker
│   ├── contentScript.js      # Content script
│   ├── popup/               # Extension popup
│   │   ├── popup.html
│   │   └── popup.js
│   ├── injectedUI/          # React components
│   │   ├── Toolbar.jsx
│   │   └── SidePanel.jsx
│   └── styles/              # CSS styles
│       └── injected.css
├── backend/                 # FastAPI backend
│   ├── app.py              # Main API server
│   └── requirements.txt    # Backend dependencies
├── core/                   # Existing core functionality
│   └── llm_extractor.py   # LLM integration
├── tools/                  # Existing tools
│   ├── dispatcher.py      # Task dispatcher
│   ├── scraper.py         # Web scraping
│   └── ...
└── main.py                # Original CLI interface
```

## 🛠️ Installation & Setup

### Prerequisites
- Python 3.8+
- Node.js 16+
- Modern browser (Chrome/Edge/Firefox)

### Backend Setup

1. **Install Python dependencies**:
```bash
cd backend
pip install -r requirements.txt
```

2. **Set up environment variables**:
```bash
export GROQ_API_KEY="your_groq_api_key"
export DATABASE_URL="sqlite:///./ai_assistant.db"  # or your PostgreSQL/MySQL URL
```

3. **Start the backend server**:
```bash
python app.py
```
The API will be available at `http://localhost:8000`

### Browser Extension Setup

1. **Load the extension**:
   - Open Chrome/Edge and go to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" and select the `extension` folder

2. **Test the extension**:
   - Navigate to any webpage
   - Click the extension icon or use Ctrl+Shift+A
   - Try the quick actions or custom prompts

## 🎯 Usage

### Quick Start
1. **Install and enable the extension**
2. **Navigate to any webpage**
3. **Use one of these methods**:
   - Right-click and select from context menu
   - Click the extension icon
   - Press Ctrl+Shift+A to toggle the assistant
   - Select text and use inline buttons

### Example Prompts
- `"Summarize this article"`
- `"Explain this technical term"` (with text selected)
- `"Translate this to Spanish"`
- `"Highlight the key points"`
- `"Remove all ads and sidebars"`
- `"Extract contact information from this page"`

### Keyboard Shortcuts
- `Ctrl+Shift+A`: Toggle assistant toolbar and panel
- `Esc`: Close tooltips and overlays

## 🔧 Configuration

### Extension Settings
Access through the extension popup:
- **Default Translation Language**: Set preferred language for translations
- **Statistics**: Track summaries, highlights, annotations, translations
- **Connection Status**: Monitor backend connectivity

### Backend Configuration
Edit `backend/app.py` to configure:
- Database connection
- API endpoints
- Task handlers
- Authentication settings

## 🗄️ Database Schema

### Core Tables
- **users**: User accounts and subscriptions
- **ui_tools**: Injected React components and CSS
- **annotations**: User annotations and highlights
- **summaries**: AI-generated summaries and translations
- **persistent_operations**: Stored filters, removals, automations

### Data Persistence
- All user operations are stored for multi-device sync
- UI components persist across page refreshes
- Annotations and highlights are page-specific
- Summaries and translations are cached for performance

## 🔌 API Endpoints

### Task Execution
- `POST /api/tasks`: Execute AI tasks
- `GET /api/tasks/{task_id}`: Get task status

### User Management
- `POST /api/users/register`: Create new user
- `GET /api/users/{user_id}/data`: Get user data

### UI Tools
- `POST /api/ui-tools`: Store injected components
- `GET /api/ui-tools/{user_id}`: Retrieve user's UI tools

## 🧩 Extending the System

### Adding New Tasks

1. **Create task handler** in `backend/app.py`:
```python
async def handle_new_task(self, request: TaskRequest) -> Dict[str, Any]:
    # Your task logic here
    return {"content": "Task result", "task_type": "new_task"}
```

2. **Register the handler**:
```python
self.task_handlers['new_task'] = self.handle_new_task
```

3. **Add frontend button** in `Toolbar.jsx`:
```jsx
React.createElement('button', {
  onClick: () => handleAction('new_task')
}, 'New Task')
```

### Creating New UI Components

1. **Create React component** in `extension/injectedUI/`
2. **Import in contentScript.js**
3. **Add to shadow DOM container**
4. **Style in `extension/styles/`**

## 🔒 Security Considerations

- API keys are stored securely in environment variables
- Content scripts run in isolated shadow DOM
- User data is encrypted in database
- CORS properly configured for API access
- Input validation on all endpoints

## 🐛 Troubleshooting

### Common Issues

1. **Extension not loading**:
   - Check manifest.json syntax
   - Ensure all files are present
   - Look for console errors

2. **Backend connection failed**:
   - Verify backend is running on port 8000
   - Check CORS settings
   - Ensure API key is set

3. **Tasks not executing**:
   - Check LLM API quota
   - Verify internet connection
   - Look at backend logs

### Debug Mode
Enable debug logging:
```bash
export DEBUG=true
python backend/app.py
```

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Add tests for new functionality
4. Submit pull request

## 📄 License

This project extends the original llm_scrapper with additional browser extension functionality.

## 🔮 Roadmap

- [ ] Mobile browser support
- [ ] Voice input/output
- [ ] Advanced automation workflows
- [ ] Team collaboration features
- [ ] Plugin marketplace
- [ ] Offline mode support
- [ ] Advanced analytics dashboard
>>>>>>> 18552f6 (improvemment)
