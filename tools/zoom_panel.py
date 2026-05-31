def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Create a zoom panel for the current page
    """
    try:
        # Generate JavaScript code for zoom panel
        zoom_panel_js = """
// Create zoom panel
(function() {
    // Remove existing panel if present
    const existingPanel = document.getElementById('ai-zoom-panel');
    if (existingPanel) {
        existingPanel.remove();
    }
    
    // Create panel container
    const panel = document.createElement('div');
    panel.id = 'ai-zoom-panel';
    panel.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: white;
        border: 2px solid #2196f3;
        border-radius: 8px;
        padding: 15px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 10000;
        font-family: Arial, sans-serif;
        min-width: 200px;
    `;
    
    // Add title
    const title = document.createElement('div');
    title.textContent = '🔍 Zoom Controls';
    title.style.cssText = `
        font-weight: bold;
        margin-bottom: 10px;
        color: #333;
        text-align: center;
    `;
    panel.appendChild(title);
    
    // Add zoom controls
    const controls = document.createElement('div');
    controls.style.cssText = `
        display: flex;
        gap: 10px;
        align-items: center;
        justify-content: center;
    `;
    
    // Zoom in button
    const zoomIn = document.createElement('button');
    zoomIn.textContent = '+';
    zoomIn.style.cssText = `
        background: #4caf50;
        color: white;
        border: none;
        border-radius: 4px;
        width: 40px;
        height: 40px;
        font-size: 20px;
        cursor: pointer;
        font-weight: bold;
    `;
    zoomIn.onclick = () => {
        const currentZoom = document.body.style.zoom ? parseFloat(document.body.style.zoom) : 1;
        const newZoom = Math.min(currentZoom + 0.1, 3);
        document.body.style.zoom = newZoom;
        updateZoomDisplay(newZoom);
    };
    
    // Zoom out button
    const zoomOut = document.createElement('button');
    zoomOut.textContent = '-';
    zoomOut.style.cssText = `
        background: #f44336;
        color: white;
        border: none;
        border-radius: 4px;
        width: 40px;
        height: 40px;
        font-size: 20px;
        cursor: pointer;
        font-weight: bold;
    `;
    zoomOut.onclick = () => {
        const currentZoom = document.body.style.zoom ? parseFloat(document.body.style.zoom) : 1;
        const newZoom = Math.max(currentZoom - 0.1, 0.5);
        document.body.style.zoom = newZoom;
        updateZoomDisplay(newZoom);
    };
    
    // Reset button
    const reset = document.createElement('button');
    reset.textContent = '↺';
    reset.style.cssText = `
        background: #ff9800;
        color: white;
        border: none;
        border-radius: 4px;
        width: 40px;
        height: 40px;
        font-size: 16px;
        cursor: pointer;
        font-weight: bold;
    `;
    reset.onclick = () => {
        document.body.style.zoom = 1;
        updateZoomDisplay(1);
    };
    
    // Zoom display
    const zoomDisplay = document.createElement('div');
    zoomDisplay.id = 'zoom-display';
    zoomDisplay.textContent = '100%';
    zoomDisplay.style.cssText = `
        font-size: 14px;
        font-weight: bold;
        color: #666;
        min-width: 40px;
        text-align: center;
    `;
    
    function updateZoomDisplay(zoomLevel) {
        zoomDisplay.textContent = Math.round(zoomLevel * 100) + '%';
    }
    
    // Assemble controls
    controls.appendChild(zoomOut);
    controls.appendChild(zoomDisplay);
    controls.appendChild(zoomIn);
    
    // Add close button
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = `
        position: absolute;
        top: 5px;
        right: 5px;
        background: none;
        border: none;
        font-size: 18px;
        cursor: pointer;
        color: #666;
        width: 20px;
        height: 20px;
    `;
    closeBtn.onclick = () => panel.remove();
    
    // Add everything to panel
    panel.appendChild(closeBtn);
    panel.appendChild(controls);
    panel.appendChild(reset);
    
    // Add panel to page
    document.body.appendChild(panel);
    
    // Initialize zoom display
    updateZoomDisplay(document.body.style.zoom ? parseFloat(document.body.style.zoom) : 1);
})();
        """
        
        return [{
            "task_type": "zoom_panel",
            "content": "Zoom panel created successfully",
            "javascript": zoom_panel_js,
            "instructions": "A zoom control panel has been added to the top-right of the page. Use + to zoom in, - to zoom out, and ↺ to reset to 100%."
        }]
        
    except Exception as e:
        return [{"error": f"Zoom panel creation failed: {str(e)}"}]
