class CaptureUI {
    constructor() {
        this.isSelecting = false;
        this.startX = 0;
        this.startY = 0;
        this.currentX = 0;
        this.currentY = 0;
        
        this.initializeElements();
        this.initializeEventListeners();
        this.setupSelectionOverlay();
    }
    
    initializeElements() {
        this.selectionOverlay = document.getElementById('selectionOverlay');
        this.selectionRect = document.getElementById('selectionRect');
        this.selectionInfo = document.getElementById('selectionInfo');
        this.selectionSize = document.getElementById('selectionSize');
        this.selectionPosition = document.getElementById('selectionPosition');
        this.captureBtn = document.getElementById('captureBtn');
        this.cancelBtn = document.getElementById('cancelBtn');
    }
    
    initializeEventListeners() {
        // Mouse events for selection
        document.addEventListener('mousedown', this.startSelection.bind(this));
        document.addEventListener('mousemove', this.updateSelection.bind(this));
        document.addEventListener('mouseup', this.endSelection.bind(this));
        
        // Button events
        this.captureBtn.addEventListener('click', this.captureSelection.bind(this));
        this.cancelBtn.addEventListener('click', this.cancelCapture.bind(this));
        
        // Keyboard events
        document.addEventListener('keydown', this.handleKeydown.bind(this));
    }
    
    setupSelectionOverlay() {
        // Make overlay cover entire screen
        this.selectionOverlay.style.position = 'fixed';
        this.selectionOverlay.style.top = '0';
        this.selectionOverlay.style.left = '0';
        this.selectionOverlay.style.width = '100vw';
        this.selectionOverlay.style.height = '100vh';
        this.selectionOverlay.style.backgroundColor = 'rgba(0, 0, 0, 0.3)';
        this.selectionOverlay.style.cursor = 'crosshair';
        this.selectionOverlay.style.zIndex = '9998';
        this.selectionOverlay.style.display = 'none';
        
        // Selection rectangle
        this.selectionRect.style.position = 'fixed';
        this.selectionRect.style.border = '2px dashed #60a5fa';
        this.selectionRect.style.backgroundColor = 'rgba(96, 165, 250, 0.1)';
        this.selectionRect.style.zIndex = '9999';
        this.selectionRect.style.display = 'none';
        this.selectionRect.style.pointerEvents = 'none';
    }
    
    startSelection(e) {
        this.isSelecting = true;
        this.startX = e.clientX;
        this.startY = e.clientY;
        this.currentX = e.clientX;
        this.currentY = e.clientY;
        
        // Show overlay and rectangle
        this.selectionOverlay.style.display = 'block';
        this.selectionRect.style.display = 'block';
        
        this.updateSelectionRect();
    }
    
    updateSelection(e) {
        if (!this.isSelecting) return;
        
        this.currentX = e.clientX;
        this.currentY = e.clientY;
        this.updateSelectionRect();
        this.updateSelectionInfo();
    }
    
    endSelection(e) {
        if (!this.isSelecting) return;
        
        this.isSelecting = false;
        this.currentX = e.clientX;
        this.currentY = e.clientY;
        
        // Update selection info one last time
        this.updateSelectionInfo();
        
        // Enable capture button if selection is valid
        const width = Math.abs(this.currentX - this.startX);
        const height = Math.abs(this.currentY - this.startY);
        this.captureBtn.disabled = width < 10 || height < 10;
    }
    
    updateSelectionRect() {
        const x = Math.min(this.startX, this.currentX);
        const y = Math.min(this.startY, this.currentY);
        const width = Math.abs(this.currentX - this.startX);
        const height = Math.abs(this.currentY - this.startY);
        
        this.selectionRect.style.left = `${x}px`;
        this.selectionRect.style.top = `${y}px`;
        this.selectionRect.style.width = `${width}px`;
        this.selectionRect.style.height = `${height}px`;
    }
    
    updateSelectionInfo() {
        const width = Math.abs(this.currentX - this.startX);
        const height = Math.abs(this.currentY - this.startY);
        const x = Math.min(this.startX, this.currentX);
        const y = Math.min(this.startY, this.currentY);
        
        this.selectionSize.textContent = `${width}×${height}`;
        this.selectionPosition.textContent = `(${x}, ${y})`;
    }
    
    async captureSelection() {
        const x = Math.min(this.startX, this.currentX);
        const y = Math.min(this.startY, this.currentY);
        const width = Math.abs(this.currentX - this.startX);
        const height = Math.abs(this.currentY - this.startY);
        
        if (width < 10 || height < 10) {
            alert('Please select a larger area');
            return;
        }
        
        try {
            // Send capture request to main process
            const imageData = await window.electronAPI.captureRegion({
                x, y, width, height
            });
            
            // Hide capture window
            window.electronAPI.hideMain();
            
            // Show overlay with captured image
            window.electronAPI.showOverlay();
            
            // You can send the image to backend here
            console.log('Captured image size:', imageData.length);
            
        } catch (error) {
            console.error('Capture failed:', error);
            alert('Failed to capture screen area');
        }
    }
    
    cancelCapture() {
        window.electronAPI.hideMain();
    }
    
    handleKeydown(e) {
        if (e.key === 'Escape') {
            this.cancelCapture();
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.captureUI = new CaptureUI();
});