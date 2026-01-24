const { contextBridge, ipcRenderer } = require('electron');

// Expose safe APIs to renderer
contextBridge.exposeInMainWorld('sightOS', {
  // Health check
  checkHealth: () => ipcRenderer.invoke('check-backend-health'),
  
  // Analysis functions
  captureAndAnalyze: (type) => ipcRenderer.invoke('capture-and-analyze', type),
  
  // Overlay control
  toggleOverlay: () => ipcRenderer.invoke('toggle-overlay'),
  setClickThrough: (clickThrough) => ipcRenderer.invoke('set-click-through', clickThrough),
  
  // Screen functions
  getScreenInfo: () => ipcRenderer.invoke('get-screen-info'),
  captureScreen: () => ipcRenderer.invoke('capture-screen'),
  
  // Events
  onOverlayState: (callback) => {
    const handler = (event, state) => callback(state);
    ipcRenderer.on('overlay-state', handler);
    return () => ipcRenderer.removeListener('overlay-state', handler);
  },
  
  onAnalysisStarted: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('analysis-started', handler);
    return () => ipcRenderer.removeListener('analysis-started', handler);
  },
  
  onAnalysisResult: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('analysis-result', handler);
    return () => ipcRenderer.removeListener('analysis-result', handler);
  },
  
  onAnalysisError: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('analysis-error', handler);
    return () => ipcRenderer.removeListener('analysis-error', handler);
  }
});