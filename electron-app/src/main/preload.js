const { contextBridge, ipcRenderer } = require('electron');

// Helper function to ensure we use 127.0.0.1 instead of localhost
const fixLocalhostUrl = (url) => {
  if (typeof url === 'string') {
    return url.replace('localhost', '127.0.0.1');
  }
  return url;
};

contextBridge.exposeInMainWorld('electronAPI', {
  // Screen capture
  captureScreen: (options) => ipcRenderer.invoke('capture-screen', options),
  captureRegion: (rect) => ipcRenderer.invoke('capture-region', rect),
  
  // Backend communication
  sendToBackend: (data) => ipcRenderer.invoke('send-to-backend', data),
  
  // Window management
  showOverlay: () => ipcRenderer.send('show-overlay'),
  hideOverlay: () => ipcRenderer.send('hide-overlay'),
  showMain: () => ipcRenderer.send('show-main'),
  
  // Config
  getConfig: () => ipcRenderer.invoke('get-config'),
  
  // Events
  onOcrData: (callback) => ipcRenderer.on('ocr-data', (event, data) => callback(data)),
  onAiResponse: (callback) => ipcRenderer.on('ai-response', (event, data) => callback(data)),
  onContentDetected: (callback) => ipcRenderer.on('content-detected', (event, data) => callback(data)),
  onStartCaptureMode: (callback) => ipcRenderer.on('start-capture-mode', () => callback()),
  onFocusChatInput: (callback) => ipcRenderer.on('focus-chat-input', () => callback()),
  onBackendReady: (callback) => ipcRenderer.on('backend-ready', () => callback()),
  onBackendWarning: (callback) => ipcRenderer.on('backend-warning', (event, data) => callback(data)),
  
  // Test function
  testBackend: () => ipcRenderer.invoke('send-to-backend', { query: 'test', options: {} })
});