// DOM Elements
let currentScreenshot = null;
let currentAnalysisType = 'code';
let backendConnected = false;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    // Check backend connection
    checkBackendConnection();
    
    // Listen for backend status updates
    window.sightOS.onBackendStatus((status) => {
        updateBackendStatus(status);
    });
});

async function checkBackendConnection() {
    try {
        const health = await window.sightOS.checkHealth();
        updateBackendStatus({ connected: true, health });
    } catch (error) {
        updateBackendStatus({ connected: false, error: error.message });
    }
}

function updateBackendStatus(status) {
    const statusBar = document.getElementById('statusBar');
    const statusText = document.getElementById('statusText');
    const statusIndicator = document.getElementById('statusIndicator');
    
    backendConnected = status.connected;
    
    if (status.connected) {
        statusBar.className = 'status-bar connected';
        statusText.innerHTML = `✅ Connected to SightOS Backend | AI: ${status.health?.ai_provider || 'Gemini'} | Version: ${status.health?.version || '1.0.0'}`;
        statusIndicator.style.display = 'none';
        
        // Enable all buttons
        document.querySelectorAll('button').forEach(btn => {
            if (btn.id !== 'screenshotUpload') btn.disabled = false;
        });
    } else {
        statusBar.className = 'status-bar disconnected';
        statusText.innerHTML = `❌ Backend not connected: ${status.error || 'Check if Python backend is running'}`;
        statusIndicator.style.display = 'none';
        
        // Disable analysis buttons
        document.querySelectorAll('button').forEach(btn => {
            if (!btn.id.includes('Tab')) btn.disabled = true;
        });
    }
}

// Screen capture functions
async function captureScreen(analysisType) {
    if (!backendConnected) {
        alert('Please start the Python backend first! Run: python app.py');
        return;
    }
    
    currentAnalysisType = analysisType;
    
    try {
        // In Electron, we can use desktopCapturer
        const sources = await window.electron.desktopCapturer.getSources({
            types: ['screen', 'window'],
            thumbnailSize: { width: 1920, height: 1080 }
        });
        
        // Show source selection (you can enhance this with a proper UI)
        const source = sources[0]; // Default to first screen
        
        // Convert thumbnail to base64
        const screenshotData = source.thumbnail.toDataURL();
        currentScreenshot = screenshotData;
        
        // Show preview
        const preview = document.getElementById('screenshotPreview');
        preview.src = screenshotData;
        preview.style.display = 'block';
        
        // Show analysis options
        analyzeScreenshot(analysisType, screenshotData);
        
    } catch (error) {
        console.error('Screen capture failed:', error);
        alert(`Screen capture failed: ${error.message}`);
    }
}

// Alternative: File upload for screenshots
document.getElementById('screenshotUpload')?.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(event) {
        currentScreenshot = event.target.result;
        const preview = document.getElementById('screenshotPreview');
        preview.src = currentScreenshot;
        preview.style.display = 'block';
        
        // Show analysis type selection
        showAnalysisTypeSelection();
    };
    reader.readAsDataURL(file);
});

async function analyzeScreenshot(type, screenshotData) {
    if (!screenshotData) {
        alert('Please capture or upload a screenshot first!');
        return;
    }
    
    // Show loading state
    const resultArea = document.getElementById('resultArea');
    const resultContent = document.getElementById('resultContent');
    const analysisMeta = document.getElementById('analysisMeta');
    
    resultArea.classList.add('show');
    resultContent.innerHTML = '<div class="loading"></div> Analyzing...';
    analysisMeta.innerHTML = '';
    
    // Disable buttons during analysis
    document.querySelectorAll('button').forEach(btn => btn.disabled = true);
    
    try {
        let result;
        const startTime = Date.now();
        
        // Call appropriate API based on type
        switch(type) {
            case 'code':
                result = await window.sightOS.analyzeCode(screenshotData);
                break;
            case 'error':
                result = await window.sightOS.analyzeError(screenshotData);
                break;
            case 'document':
                result = await window.sightOS.analyzeDocument(screenshotData);
                break;
            default:
                throw new Error('Unknown analysis type');
        }
        
        const responseTime = Date.now() - startTime;
        
        if (result.success) {
            // Display result
            resultContent.innerHTML = result.data.answer || 
                                     result.data.message || 
                                     result.data.summary ||
                                     'Analysis complete.';
            
            // Display metadata
            let metaHTML = `⏱️ Response time: ${responseTime}ms`;
            if (result.data.confidence) {
                metaHTML += ` | Confidence: ${(result.data.confidence * 100).toFixed(0)}%`;
            }
            if (result.data.ai_used) {
                metaHTML += ` | AI: ${result.data.ai_used}`;
            }
            analysisMeta.innerHTML = metaHTML;
            
        } else {
            resultContent.innerHTML = `❌ Analysis failed: ${result.error}`;
        }
        
    } catch (error) {
        console.error('Analysis error:', error);
        resultContent.innerHTML = `❌ Error: ${error.message}`;
        analysisMeta.innerHTML = 'Please check if the backend is running on http://localhost:5000';
    } finally {
        // Re-enable buttons
        document.querySelectorAll('button').forEach(btn => {
            if (!btn.id.includes('Tab') && backendConnected) btn.disabled = false;
        });
    }
}

// Tab switching
function showTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.style.display = 'none';
    });
    
    // Remove active class from all buttons
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab and activate button
    document.getElementById(tabName + 'Tab').style.display = 'block';
    event.target.classList.add('active');
}

// Initialize to show capture tab
showTab('capture');