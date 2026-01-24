class SightOSOverlay {
    constructor() {
        this.isPanelVisible = false;
        this.isAnalyzing = false;
        this.backendConnected = false;
        this.currentSelection = null;
        
        this.init();
    }
    
    async init() {
        console.log('Initializing SightOS Overlay...');
        
        // Cache DOM elements
        this.elements = {
            hotspot: document.getElementById('hotspot'),
            controlPanel: document.getElementById('controlPanel'),
            closePanel: document.getElementById('closePanel'),
            statusDot: document.getElementById('statusDot'),
            analyzeCodeBtn: document.getElementById('analyzeCodeBtn'),
            analyzeErrorBtn: document.getElementById('analyzeErrorBtn'),
            analyzeDocBtn: document.getElementById('analyzeDocBtn'),
            settingsBtn: document.getElementById('settingsBtn'),
            loading: document.getElementById('loading'),
            loadingText: document.getElementById('loadingText'),
            resultsPanel: document.getElementById('resultsPanel'),
            resultContent: document.getElementById('resultContent'),
            resultType: document.getElementById('resultType'),
            resultTime: document.getElementById('resultTime'),
            errorMessage: document.getElementById('errorMessage'),
            errorText: document.getElementById('errorText'),
            selectionArea: document.getElementById('selectionArea')
        };
        
        // Setup event listeners
        this.setupEventListeners();
        
        // Setup IPC event listeners
        this.setupIpcListeners();
        
        // Check backend connection
        await this.checkBackendConnection();
        
        console.log('SightOS Overlay initialized');
    }
    
    setupEventListeners() {
        // Hotspot click - toggle panel
        this.elements.hotspot.addEventListener('click', (e) => {
            e.stopPropagation();
            this.togglePanel();
        });
        
        // Close panel button
        this.elements.closePanel.addEventListener('click', () => {
            this.hidePanel();
        });
        
        // Analysis buttons
        this.elements.analyzeCodeBtn.addEventListener('click', () => this.analyze('code'));
        this.elements.analyzeErrorBtn.addEventListener('click', () => this.analyze('error'));
        this.elements.analyzeDocBtn.addEventListener('click', () => this.analyze('document'));
        
        // Settings button
        this.elements.settingsBtn.addEventListener('click', () => {
            this.showMessage('Settings will be available in a future update');
        });
        
        // Close panel when clicking outside (on the overlay itself)
        document.addEventListener('click', (e) => {
            if (this.isPanelVisible && 
                !this.elements.controlPanel.contains(e.target) && 
                !this.elements.hotspot.contains(e.target)) {
                this.hidePanel();
            }
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            // Escape key hides panel
            if (e.key === 'Escape' && this.isPanelVisible) {
                this.hidePanel();
                e.preventDefault();
            }
            
            // Ctrl+Shift+C for code analysis
            if (e.ctrlKey && e.shiftKey && e.key === 'C') {
                this.analyze('code');
                e.preventDefault();
            }
            
            // Ctrl+Shift+E for error analysis
            if (e.ctrlKey && e.shiftKey && e.key === 'E') {
                this.analyze('error');
                e.preventDefault();
            }
        });
    }
    
    setupIpcListeners() {
        // Overlay state (show/hide from main process)
        window.sightOS.onOverlayState((state) => {
            if (state.visible) {
                this.showPanel();
            } else {
                this.hidePanel();
            }
        });
        
        // Analysis started
        window.sightOS.onAnalysisStarted((data) => {
            this.showLoading(this.getAnalysisLabel(data.type), true);
        });
        
        // Analysis result
        window.sightOS.onAnalysisResult((data) => {
            this.showResult(data);
        });
        
        // Analysis error
        window.sightOS.onAnalysisError((data) => {
            this.showError(data.error || 'Analysis failed');
        });
    }
    
    async checkBackendConnection() {
        try {
            const result = await window.sightOS.checkHealth();
            this.backendConnected = result.success;
            
            if (result.success) {
                this.elements.statusDot.classList.add('connected');
                this.updateStatus('Connected to SightOS AI');
            } else {
                this.elements.statusDot.classList.remove('connected');
                this.updateStatus('Backend not connected');
                this.showError('Cannot connect to AI backend. Make sure Python server is running on port 8000.');
            }
        } catch (error) {
            console.error('Health check failed:', error);
            this.backendConnected = false;
            this.elements.statusDot.classList.remove('connected');
            this.updateStatus('Connection failed');
        }
    }
    
    updateStatus(message) {
        // Update UI status if needed
        console.log('Status:', message);
    }
    
    togglePanel() {
        if (this.isPanelVisible) {
            this.hidePanel();
        } else {
            this.showPanel();
        }
    }
    
    showPanel() {
        if (this.isPanelVisible) return;
        
        this.isPanelVisible = true;
        this.elements.controlPanel.classList.add('visible');
        
        // Make overlay clickable
        window.sightOS.setClickThrough(false);
        
        // Hide hotspot when panel is open
        this.elements.hotspot.classList.add('hidden');
        
        console.log('Panel shown');
    }
    
    hidePanel() {
        if (!this.isPanelVisible) return;
        
        this.isPanelVisible = false;
        this.elements.controlPanel.classList.remove('visible');
        
        // Make overlay click-through again
        window.sightOS.setClickThrough(true);
        
        // Show hotspot again
        setTimeout(() => {
            this.elements.hotspot.classList.remove('hidden');
        }, 300);
        
        console.log('Panel hidden');
    }
    
    async analyze(type) {
        if (!this.backendConnected) {
            this.showError('AI backend not connected. Please start the Python server.');
            await this.checkBackendConnection();
            return;
        }
        
        if (this.isAnalyzing) {
            this.showError('Please wait for current analysis to complete');
            return;
        }
        
        this.isAnalyzing = true;
        this.showLoading(`Capturing screen for ${this.getAnalysisLabel(type)}...`, true);
        this.hideResults();
        this.hideError();
        
        try {
            await window.sightOS.captureAndAnalyze(type);
        } catch (error) {
            console.error('Analysis error:', error);
            this.showError(error.message || 'Failed to start analysis');
            this.isAnalyzing = false;
            this.hideLoading();
        }
    }
    
    showLoading(message, show = true) {
        if (show) {
            this.elements.loadingText.textContent = message;
            this.elements.loading.classList.add('active');
        } else {
            this.elements.loading.classList.remove('active');
        }
    }
    
    hideLoading() {
        this.elements.loading.classList.remove('active');
    }
    
    showResult(data) {
        this.isAnalyzing = false;
        this.hideLoading();
        this.hideError();
        
        // Format the result
        const result = data.result;
        const type = data.type || 'analysis';
        
        let content = '';
        
        if (result.answer) {
            content = result.answer;
        } else if (result.message) {
            content = result.message;
        } else if (result.summary) {
            content = result.summary;
        } else {
            content = JSON.stringify(result, null, 2);
        }
        
        // Update UI
        this.elements.resultType.textContent = this.getAnalysisLabel(type);
        this.elements.resultTime.textContent = new Date().toLocaleTimeString();
        this.elements.resultContent.innerHTML = this.formatContent(content);
        
        // Show results panel
        this.elements.resultsPanel.classList.add('visible');
        
        // Auto-scroll to top of results
        this.elements.resultsPanel.scrollTop = 0;
        
        console.log(`Analysis complete: ${type}`);
    }
    
    hideResults() {
        this.elements.resultsPanel.classList.remove('visible');
    }
    
    showError(message) {
        this.isAnalyzing = false;
        this.hideLoading();
        this.hideResults();
        
        this.elements.errorText.textContent = message;
        this.elements.errorMessage.classList.add('visible');
        
        console.error('Error:', message);
    }
    
    hideError() {
        this.elements.errorMessage.classList.remove('visible');
    }
    
    showMessage(message) {
        // For simple status messages
        this.elements.resultContent.textContent = message;
        this.elements.resultType.textContent = 'Info';
        this.elements.resultTime.textContent = new Date().toLocaleTimeString();
        this.elements.resultsPanel.classList.add('visible');
    }
    
    getAnalysisLabel(type) {
        const labels = {
            code: 'Code Analysis',
            error: 'Error Debugging',
            document: 'Document Reading'
        };
        return labels[type] || 'Analysis';
    }
    
    formatContent(text) {
        // Basic formatting for AI responses
        let formatted = text
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold
            .replace(/\*(.*?)\*/g, '<em>$1</em>') // Italic
            .replace(/\n/g, '<br>') // Line breaks
            .replace(/^- (.*?)(?=\n|$)/gm, '• $1<br>'); // Bullet points
        
        return formatted;
    }
    
    // Area selection methods (for future enhancement)
    startAreaSelection() {
        // Implement area selection for partial screen capture
        console.log('Area selection mode activated');
    }
    
    stopAreaSelection() {
        console.log('Area selection mode deactivated');
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    // Give a small delay for everything to load
    setTimeout(() => {
        window.overlayApp = new SightOSOverlay();
        
        // Make hotspot visible after initialization
        document.getElementById('hotspot').classList.remove('hidden');
    }, 100);
});