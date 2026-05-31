class AutomationManager {
    constructor() {
        this.user = null;
        this.documents = [];
        this.fieldMappings = [];
        this.automationLogs = [];
        this.extractionResults = null;
        this.init();
    }

    async init() {
        await this.loadUserInfo();
        await this.loadDocuments();
        await this.loadFieldMappings();
        await this.loadAutomationLogs();
        await this.autoPopulateUrl();
        this.setupFileUpload();
        this.setupRAGQuery();
    }

    async autoPopulateUrl() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && tab.url) {
                const urlInput = document.getElementById('target-url');
                if (urlInput) {
                    urlInput.value = tab.url;
                    console.log('DEBUG: Auto-populated target URL:', tab.url);
                }
            }
        } catch (error) {
            console.error('Error auto-populating URL:', error);
        }
    }

    async loadUserInfo() {
        try {
            const user = await this.getStoredData('user');
            if (user) {
                this.user = user;
            } else {
                this.showMessage('Please log in to use automation features', 'error');
                setTimeout(() => {
                    window.location.href = 'popup-auth.html';
                }, 2000);
            }
        } catch (error) {
            console.error('Error loading user info:', error);
        }
    }

    async makeApiCall(endpoint, method = 'GET', body = null) {
        try {
            console.log('DEBUG: Making API call through background script:', endpoint);
            
            const response = await chrome.runtime.sendMessage({
                type: 'API_REQUEST',
                data: {
                    endpoint: endpoint,
                    method: method,
                    body: body
                }
            });
            
            console.log('DEBUG: API response from background:', response);
            return response;
        } catch (error) {
            console.error('DEBUG: API call error:', error);
            return { success: false, error: error.message };
        }
    }

    async loadDocuments() {
        try {
            console.log('DEBUG: Loading documents...');
            const response = await this.makeApiCall('/api/user/documents', 'GET');
            
            if (response && response.success) {
                this.documents = response.data;
                this.renderDocuments();
            } else {
                console.error('Failed to load documents:', response?.error);
                this.showMessage('Failed to load documents', 'error');
            }
        } catch (error) {
            console.error('Error loading documents:', error);
            this.showMessage('Error loading documents', 'error');
        }
    }

    async loadFieldMappings() {
        try {
            console.log('DEBUG: Loading field mappings...');
            const response = await this.makeApiCall('/api/field-mappings', 'GET');
            
            if (response && response.success) {
                this.fieldMappings = response.data;
                this.renderFieldMappings();
            } else {
                console.error('Failed to load field mappings:', response?.error);
                this.showMessage('Failed to load field mappings', 'error');
            }
        } catch (error) {
            console.error('Error loading field mappings:', error);
            this.showMessage('Error loading field mappings', 'error');
        }
    }

    async loadAutomationLogs() {
        try {
            console.log('DEBUG: Loading automation logs...');
            const response = await this.makeApiCall('/api/automation/logs', 'GET');
            
            if (response && response.success) {
                this.automationLogs = response.data;
                this.renderAutomationLogs();
            } else {
                console.error('Failed to load automation logs:', response?.error);
                this.showMessage('Failed to load automation logs', 'error');
            }
        } catch (error) {
            console.error('Error loading automation logs:', error);
            this.showMessage('Error loading automation logs', 'error');
        }
    }

    renderDocuments() {
        const documentsList = document.getElementById('documents-list');
        
        if (this.documents.length === 0) {
            documentsList.innerHTML = `
                <div class="empty-state">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 00-.293.707V16"></path>
                    </svg>
                    <h3>No Documents</h3>
                    <p>Upload your personal documents to enable intelligent form filling</p>
                </div>
            `;
            return;
        }

        const documentsHTML = this.documents.map(doc => `
            <div class="document-item">
                <div class="document-info">
                    <h4>${doc.title}</h4>
                    <p>${doc.document_type} • ${new Date(doc.created_at).toLocaleDateString()}</p>
                    <div class="document-tags">
                        ${doc.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
                    </div>
                </div>
                <button class="btn btn-danger delete-doc-btn" data-id="${doc.document_id}">🗑️</button>
            </div>
        `).join('');

        documentsList.innerHTML = documentsHTML;
    }

    renderFieldMappings() {
        const mappingsList = document.getElementById('mappings-list');
        
        if (this.fieldMappings.length === 0) {
            mappingsList.innerHTML = `
                <div class="empty-state">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path>
                    </svg>
                    <h3>No Field Mappings</h3>
                    <p>Create field mappings to automate form filling</p>
                </div>
            `;
            return;
        }

        const mappingsHTML = `
            <div class="field-mapping-grid">
                <div class="field-mapping-item">
                    <strong>Field Name</strong>
                </div>
                <div class="field-mapping-item">
                    <strong>Value</strong>
                </div>
                <div class="field-mapping-item">
                    <strong>Type</strong>
                </div>
                <div class="field-mapping-item">
                    <strong>Actions</strong>
                </div>
                ${this.fieldMappings.map(mapping => `
                    <div class="field-mapping-item">
                        ${mapping.field_name}
                    </div>
                    <div class="field-mapping-item">
                        ${mapping.field_value}
                    </div>
                    <div class="field-mapping-item">
                        <span class="tag">${mapping.field_type}</span>
                    </div>
                    <div class="field-mapping-item">
                        <button class="btn btn-danger delete-mapping-btn" data-id="${mapping.mapping_id}">🗑️</button>
                    </div>
                `).join('')}
            </div>
        `;

        mappingsList.innerHTML = mappingsHTML;
    }

    renderAutomationLogs() {
        const logsList = document.getElementById('automation-logs');
        
        if (this.automationLogs.length === 0) {
            logsList.innerHTML = `
                <div class="empty-state">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                    </svg>
                    <h3>No Automation Logs</h3>
                    <p>Start using automation features to see activity logs</p>
                </div>
            `;
            return;
        }

        const logsHTML = this.automationLogs.map(log => {
            const confidenceClass = log.confidence_score >= 0.8 ? 'confidence-badge' : 
                                   log.confidence_score >= 0.5 ? 'confidence-medium' : 'confidence-low';
            
            return `
                <div class="log-item">
                    <div class="log-header">
                        <span class="log-action">${log.action_type.replace('_', ' ').toUpperCase()}</span>
                        <div class="log-meta">
                            <span class="${confidenceClass}">${(log.confidence_score * 100).toFixed(0)}%</span>
                            <span>${log.execution_time.toFixed(2)}s</span>
                        </div>
                    </div>
                    <div class="log-fields">
                        <strong>Page:</strong> ${new URL(log.page_url).hostname}<br>
                        <strong>Fields:</strong> ${log.fields_processed.join(', ')}<br>
                        <strong>Status:</strong> ${log.success ? '✅ Success' : '❌ Failed'}<br>
                        ${log.error_message ? `<strong>Error:</strong> ${log.error_message}` : ''}
                    </div>
                </div>
            `;
        }).join('');

        logsList.innerHTML = logsHTML;
    }

    async uploadDocument() {
        try {
            console.log('DEBUG: Uploading document...');
            const title = document.getElementById('document-title').value.trim();
            const type = document.getElementById('document-type').value;
            const content = document.getElementById('document-content').value.trim();
            const tagsInput = document.getElementById('document-tags').value.trim();
            const tags = tagsInput ? tagsInput.split(',').map(tag => tag.trim()) : [];

            if (!title || !content) {
                this.showMessage('Please fill in title and content', 'error');
                return;
            }

            const documentData = {
                title,
                content,
                document_type: type,
                tags
            };

            console.log('DEBUG: Document data:', documentData);
            
            const response = await this.makeApiCall('/api/user/documents', 'POST', documentData);
            
            if (response && response.success) {
                this.showMessage('Document uploaded successfully', 'success');
                this.clearDocumentForm();
                await this.loadDocuments();
            } else {
                console.error('Failed to upload document:', response?.error);
                this.showMessage('Failed to upload document', 'error');
            }
        } catch (error) {
            console.error('Error uploading document:', error);
            this.showMessage('Error uploading document', 'error');
        }
    }

    async saveFieldMapping() {
        try {
            const fieldName = document.getElementById('field-name').value.trim();
            const fieldValue = document.getElementById('field-value').value.trim();
            const fieldType = document.getElementById('field-type').value;

            if (!fieldName || !fieldValue) {
                this.showMessage('Please fill in field name and value', 'error');
                return;
            }

            const response = await this.makeApiCall('/api/field-mappings', 'POST', {
                field_name: fieldName,
                field_value: fieldValue,
                field_type: fieldType,
                confidence_score: 1.0
            });

            if (response && response.success) {
                this.showMessage(response.message || 'Field mapping saved', 'success');
                this.clearMappingForm();
                await this.loadFieldMappings();
            } else {
                this.showMessage(response?.error || 'Failed to save field mapping', 'error');
            }
        } catch (error) {
            console.error('Error saving field mapping:', error);
            this.showMessage('Error saving field mapping', 'error');
        }
    }

    async extractFormFields() {
        try {
            console.log('DEBUG: extractFormFields called - scanning active tab DOM');
            this.showMessage('Scanning page for form fields...', 'info');

            // Ask the content script on the active tab to extract real DOM fields
            // Find the most recent active tab that is NOT the extension itself
            const tabs = await chrome.tabs.query({ currentWindow: true });
            let tab = tabs.find(t => t.active && !t.url.includes(chrome.runtime.id));
            
            // Fallback: search for any non-extension tab if active one is us
            if (!tab) {
                tab = tabs.find(t => !t.url.includes(chrome.runtime.id));
            }

            if (!tab) {
                this.showMessage('No target webpage found. Please open a website to automate.', 'error');
                return;
            }

            const result = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PAGE_FIELDS' });
            console.log('DEBUG: EXTRACT_PAGE_FIELDS response:', result);

            if (result && result.success && result.data) {
                const extracted_fields = result.data;
                const fieldCount = Object.keys(extracted_fields).length;
                if (fieldCount === 0) {
                    this.showMessage('No form fields found on active page', 'info');
                    return;
                }
                this.extractionResults = {
                    extracted_fields,
                    confidence_score: 1.0,
                    execution_time: 0
                };
                this.renderExtractionResults();
                this.showMessage(`Found ${fieldCount} form fields on page`, 'success');
            } else {
                this.showMessage('Could not scan page. Make sure the extension is active on the target page.', 'error');
            }
        } catch (error) {
            console.error('Error extracting form fields:', error);
            this.showMessage('Error scanning form fields. Try refreshing the page.', 'error');
        }
    }

    async fillFormAutomatically() {
        try {
            console.log('DEBUG: fillFormAutomatically called');

            if (!this.extractionResults) {
                this.showMessage('Please extract form fields first', 'error');
                return;
            }

            const tabs = await chrome.tabs.query({ currentWindow: true });
            let tab = tabs.find(t => t.active && !t.url.includes(chrome.runtime.id));
            if (!tab) tab = tabs.find(t => !t.url.includes(chrome.runtime.id));

            const targetUrl = tab ? tab.url : document.getElementById('target-url').value.trim();

            this.showMessage('Filling form automatically...', 'info');

            const response = await this.makeApiCall('/api/automation/fill-form', 'POST', {
                page_url: targetUrl,
                action_type: 'form_fill',
                form_fields: this.extractionResults.extracted_fields
            });

            console.log('DEBUG: Fill form response:', response);

            if (response && response.success) {
                const data = response.data;
                const avgConf = data.average_confidence || 0;
                this.showMessage(`Form filled with ${avgConf.toFixed ? avgConf.toFixed(0) : Math.round(avgConf)}% confidence`, 'success');
                this.renderFillResults(data);

                // Send selector→value pairs to active tab's content script
                const fillData = Object.entries(data.field_mappings || {}).map(([fieldName, value]) => ({
                    selector: this.extractionResults.extracted_fields[fieldName],
                    value: value
                })).filter(item => item.selector);

                if (fillData.length > 0 && tab) {
                    chrome.tabs.sendMessage(tab.id, { type: 'FILL_FORM_FIELDS', data: fillData });
                }

                await this.loadAutomationLogs();
            } else {
                this.showMessage(response?.error || 'Failed to fill form', 'error');
            }
        } catch (error) {
            console.error('Error filling form:', error);
            this.showMessage('Error filling form', 'error');
        }
    }

    renderExtractionResults() {
        const resultsDiv = document.getElementById('extraction-results');
        
        if (!this.extractionResults) {
            return;
        }

        const fieldsHTML = Object.entries(this.extractionResults.extracted_fields).map(([fieldName, selector]) => `
            <div style="padding: 10px; border: 1px solid #25254a; background: #13131f; border-radius: 6px; margin-bottom: 10px; color: #a0a0c8;">
                <strong style="color: #e2e2f0;">${fieldName}:</strong> ${selector}
            </div>
        `).join('');

        resultsDiv.innerHTML = `
            <div style="background: #1a1a2e; padding: 15px; border-radius: 8px; margin-bottom: 15px; border: 1px solid #25254a;">
                <h4 style="color: #6366f1; margin-bottom: 8px;">🔍 Extraction Results</h4>
                <p><strong>Confidence:</strong> ${(this.extractionResults.confidence_score * 100).toFixed(0)}%</p>
                <p><strong>Execution Time:</strong> ${this.extractionResults.execution_time.toFixed(2)}s</p>
                <p><strong>Fields Found:</strong> ${Object.keys(this.extractionResults.extracted_fields).length}</p>
            </div>
            <h5 style="color: #c4c4e0; margin-bottom: 10px;">📋 Detected Form Fields:</h5>
            ${fieldsHTML}
        `;
    }

    renderFillResults(results) {
        const resultsDiv = document.getElementById('extraction-results');
        
        const mappingsHTML = Object.entries(results.field_mappings).map(([fieldName, value]) => {
            const confidence = results.confidence_scores[fieldName];
            const confidenceClass = confidence >= 0.8 ? 'confidence-badge' : 
                                   confidence >= 0.5 ? 'confidence-medium' : 'confidence-low';
            
            return `
                <div style="padding: 10px; border: 1px solid #25254a; background: #13131f; border-radius: 6px; margin-bottom: 10px; color: #a0a0c8;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span><strong style="color: #e2e2f0;">${fieldName}:</strong> ${value}</span>
                        <span class="${confidenceClass}">${(confidence * 100).toFixed(0)}%</span>
                    </div>
                </div>
            `;
        }).join('');

        resultsDiv.innerHTML = `
            <div style="background: #1a1a2e; padding: 15px; border-radius: 8px; margin-bottom: 15px; border: 1px solid #25254a;">
                <h4 style="color: #10b981; margin-bottom: 8px;">🚀 Form Fill Results</h4>
                <p><strong>Average Confidence:</strong> ${results.average_confidence.toFixed(0)}%</p>
                <p><strong>Relevant Documents:</strong> ${results.relevant_documents}</p>
                <p><strong>Execution Time:</strong> ${results.execution_time.toFixed(2)}s</p>
            </div>
            <h5 style="color: #c4c4e0; margin-bottom: 10px;">📋 Field Mappings:</h5>
            ${mappingsHTML}
        `;
    }

    clearDocumentForm() {
        document.getElementById('document-title').value = '';
        document.getElementById('document-type').value = 'general';
        document.getElementById('document-content').value = '';
        document.getElementById('document-tags').value = '';
    }

    clearMappingForm() {
        document.getElementById('field-name').value = '';
        document.getElementById('field-value').value = '';
        document.getElementById('field-type').value = 'text';
    }

    async deleteDocument(documentId) {
        if (!confirm('Are you sure you want to delete this document?')) return;
        try {
            const response = await this.makeApiCall(`/api/user/documents/${documentId}`, 'DELETE');
            if (response && response.success) {
                this.showMessage('Document deleted successfully', 'success');
                await this.loadDocuments();
            } else {
                this.showMessage('Failed to delete document', 'error');
            }
        } catch (error) {
            console.error('Error deleting document:', error);
            this.showMessage('Error deleting document', 'error');
        }
    }

    async deleteFieldMapping(mappingId) {
        if (!confirm('Are you sure you want to delete this field mapping?')) return;
        try {
            const response = await this.makeApiCall(`/api/field-mappings/${mappingId}`, 'DELETE');
            if (response && response.success) {
                this.showMessage('Field mapping deleted successfully', 'success');
                await this.loadFieldMappings();
            } else {
                this.showMessage('Failed to delete field mapping', 'error');
            }
        } catch (error) {
            console.error('Error deleting field mapping:', error);
            this.showMessage('Error deleting field mapping', 'error');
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

    setupFileUpload() {
        const fileInput = document.getElementById('document-upload');
        const fileInfo = document.getElementById('file-info');
        const contentTextarea = document.getElementById('document-content');

        fileInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) {
                fileInfo.textContent = '';
                return;
            }

            fileInfo.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(1)} KB) - Processing...`;
            
            try {
                const content = await this.readFileContent(file);
                contentTextarea.value = content;
                fileInfo.textContent = `✅ ${file.name} (${(file.size / 1024).toFixed(1)} KB) - Ready to upload`;
                
                // Auto-generate title from filename if empty
                const titleInput = document.getElementById('document-title');
                if (!titleInput.value.trim()) {
                    titleInput.value = file.name.replace(/\.[^/.]+$/, ""); // Remove extension
                }
                
                // Auto-generate tags based on file type and content
                const tagsInput = document.getElementById('document-tags');
                if (!tagsInput.value.trim()) {
                    const fileType = file.name.split('.').pop().toLowerCase();
                    const tags = [fileType];
                    
                    // Add content-based tags
                    if (content.toLowerCase().includes('resume') || content.toLowerCase().includes('cv')) {
                        tags.push('resume', 'work');
                    }
                    if (content.toLowerCase().includes('contact') || content.toLowerCase().includes('phone') || content.toLowerCase().includes('email')) {
                        tags.push('contact');
                    }
                    if (content.toLowerCase().includes('medical') || content.toLowerCase().includes('health')) {
                        tags.push('medical');
                    }
                    if (content.toLowerCase().includes('financial') || content.toLowerCase().includes('bank') || content.toLowerCase().includes('income')) {
                        tags.push('financial');
                    }
                    
                    tagsInput.value = tags.join(', ');
                }
            } catch (error) {
                console.error('Error reading file:', error);
                fileInfo.textContent = `❌ Error reading ${file.name}`;
                this.showMessage('Failed to read file content', 'error');
            }
        });
    }

    async readFileContent(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(e);
            reader.readAsText(file);
        });
    }

    setupRAGQuery() {
        // This is called when the RAG tab is shown
        window.queryRAG = () => this.performRAGQuery();
        window.clearRAGQuery = () => this.clearRAGQuery();
    }

    async performRAGQuery() {
        try {
            const query = document.getElementById('rag-query').value.trim();
            if (!query) {
                this.showMessage('Please enter a query', 'error');
                return;
            }

            this.showMessage('🔍 Searching your documents...', 'info');

            const response = await this.makeApiCall('/api/rag/query', 'POST', { query });

            // Backend returns flat object: { success, answer, sources, confidence, fields }
            if (response && response.success) {
                this.renderRAGResults({
                    answer: response.answer,
                    sources: response.sources || [],
                    confidence: response.confidence || 0,
                    query: query
                });
                this.showMessage('Query completed successfully', 'success');
            } else {
                console.error('RAG query failed:', response?.error);
                this.showMessage(response?.error || 'Failed to query documents', 'error');
            }
        } catch (error) {
            console.error('Error performing RAG query:', error);
            this.showMessage('Error querying documents', 'error');
        }
    }

    renderRAGResults(result) {
        const resultsContainer = document.getElementById('rag-results');

        // Backend returns a flat object: { query, answer, sources, confidence }
        if (!result || !result.answer) {
            resultsContainer.innerHTML = `
                <div class="empty-state">
                    <p>No relevant information found in your documents.</p>
                    <p>Try uploading more documents or rephrasing your query.</p>
                </div>
            `;
            return;
        }

        const confidenceClass = result.confidence >= 0.8 ? '' :
                               result.confidence >= 0.6 ? 'rag-confidence-medium' : 'rag-confidence-low';

        const sourcesHTML = (result.sources || []).map(source => `
            <div class="rag-source-item">
                📄 ${source.title || 'Untitled'} — ${source.type || source.document_type || ''}
                ${source.relevance !== undefined ? `(relevance: ${Math.round(source.relevance * 100)}%)` : ''}
            </div>
        `).join('');

        resultsContainer.innerHTML = `
            <div class="rag-result-item">
                <div class="rag-question">
                    Q: ${result.query || ''}
                    <span class="rag-confidence ${confidenceClass}">${Math.round((result.confidence || 0) * 100)}% confidence</span>
                </div>
                <div class="rag-answer">${result.answer}</div>
                <div class="rag-sources">
                    <strong>Sources:</strong>
                    ${sourcesHTML || '<em>No sources</em>'}
                </div>
            </div>
        `;
    }

    clearRAGQuery() {
        document.getElementById('rag-query').value = '';
        document.getElementById('rag-results').innerHTML = `
            <div class="loading">Enter a query above to search your documents...</div>
        `;
    }
}

// Tab switching — single authoritative implementation
// Takes the clicked element explicitly to avoid relying on the global `event` object
function showTab(tabName, el) {
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.remove('active');
    });
    document.getElementById(`${tabName}-tab`).classList.add('active');
    if (el) el.classList.add('active');
}

// Global functions for HTML onclick handlers
function uploadDocument() {
    console.log('DEBUG: uploadDocument button clicked');
    if (window.automationManager) {
        window.automationManager.uploadDocument();
    } else {
        console.error('DEBUG: automationManager not found');
    }
}

// Initialize automation manager when page loads
document.addEventListener('DOMContentLoaded', () => {
    console.log('DEBUG: Automation page DOM content loaded');
    window.automationManager = new AutomationManager();
    console.log('DEBUG: AutomationManager created:', window.automationManager);

    // Tab switching
    document.getElementById('tab-bar').addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (btn) {
            const tabId = btn.getAttribute('data-tab');
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.querySelectorAll('.tab-content').forEach(p => p.classList.remove('active'));
            document.getElementById(tabId + '-tab').classList.add('active');
        }
    });

    // Static Buttons
    document.getElementById('btn-upload-doc').addEventListener('click', () => window.automationManager.uploadDocument());
    document.getElementById('btn-clear-doc').addEventListener('click', () => window.automationManager.clearDocumentForm());
    
    document.getElementById('btn-query-rag').addEventListener('click', () => window.automationManager.performRAGQuery());
    document.getElementById('btn-clear-rag').addEventListener('click', () => window.automationManager.clearRAGQuery());
    
    document.getElementById('btn-save-mapping').addEventListener('click', () => window.automationManager.saveFieldMapping());
    document.getElementById('btn-clear-mapping').addEventListener('click', () => window.automationManager.clearMappingForm());
    
    document.getElementById('btn-extract-fields').addEventListener('click', () => window.automationManager.extractFormFields());
    document.getElementById('btn-auto-fill').addEventListener('click', () => window.automationManager.fillFormAutomatically());

    // Dynamic List Buttons (Event Delegation)
    document.getElementById('documents-list').addEventListener('click', (e) => {
        const btn = e.target.closest('.delete-doc-btn');
        if (btn) {
            window.automationManager.deleteDocument(btn.getAttribute('data-id'));
        }
    });

    document.getElementById('mappings-list').addEventListener('click', (e) => {
        const btn = e.target.closest('.delete-mapping-btn');
        if (btn) {
            window.automationManager.deleteFieldMapping(btn.getAttribute('data-id'));
        }
    });
});
