const { app, BrowserWindow, screen, globalShortcut, ipcMain, Tray, Menu, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

let overlayWindow = null;
let controlWindow = null;
let isOverlayVisible = false;
const API_BASE_URL = 'http://127.0.0.1:8000'; // PORT 8000!

// Disable GPU acceleration to fix errors
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-software-rasterizer');

// Create a simple tray icon
function createDefaultIcon() {
  const { nativeImage } = require('electron');
  try {
    // Try to create a simple icon
    const canvas = require('canvas').createCanvas(16, 16);
    const ctx = canvas.getContext('2d');
    
    // Draw a simple eye icon
    ctx.fillStyle = '#667eea';
    ctx.beginPath();
    ctx.arc(8, 8, 7, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(8, 8, 3, 0, Math.PI * 2);
    ctx.fill();
    
    const buffer = canvas.toBuffer('image/png');
    return nativeImage.createFromBuffer(buffer);
  } catch (error) {
    console.warn('Could not create canvas icon:', error.message);
    // Return empty icon
    return nativeImage.createEmpty();
  }
}

function createTray() {
  try {
    let trayIcon;
    
    // Try to load icon
    const iconPath = path.join(__dirname, 'icon.png');
    if (fs.existsSync(iconPath)) {
      const { nativeImage } = require('electron');
      trayIcon = nativeImage.createFromPath(iconPath);
    }
    
    // Create default icon if none found
    if (!trayIcon || trayIcon.isEmpty()) {
      trayIcon = createDefaultIcon();
    }
    
    const tray = new Tray(trayIcon);
    
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Show/Hide Overlay (Ctrl+Shift+O)', click: () => toggleOverlay() },
      { label: 'Analyze Code (Ctrl+Shift+C)', click: () => captureScreenAndAnalyze('code') },
      { label: 'Debug Error (Ctrl+Shift+E)', click: () => captureScreenAndAnalyze('error') },
      { type: 'separator' },
      { label: 'Check Backend', click: () => checkBackendStatus() },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ]);
    
    tray.setToolTip('SightOS - AI Screen Analysis');
    tray.setContextMenu(contextMenu);
    
    tray.on('click', () => {
      toggleOverlay();
    });
    
    return tray;
  } catch (error) {
    console.warn('Failed to create tray:', error.message);
    return null;
  }
}

async function checkBackendStatus() {
  try {
    const response = await axios.get(`${API_BASE_URL}/api/health`, { timeout: 3000 });
    console.log('✅ Backend Status:', response.data);
    
    if (overlayWindow && overlayWindow.webContents) {
      overlayWindow.webContents.send('backend-status', {
        connected: true,
        data: response.data
      });
    }
    
    return true;
  } catch (error) {
    console.log('❌ Backend not connected on port 8000');
    console.log('   Please run: cd python-backend && python app.py');
    return false;
  }
}

function createOverlayWindow() {
  try {
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    
    overlayWindow = new BrowserWindow({
      width: width,
      height: height,
      x: 0,
      y: 0,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      fullscreenable: false,
      hasShadow: false,
      focusable: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        preload: path.join(__dirname, 'preload.js')
      },
      // Additional settings to prevent GPU issues
      backgroundColor: '#00000000',
      show: false
    });

    // Make window click-through when not in use
    overlayWindow.setIgnoreMouseEvents(true);
    
    // Load overlay HTML
    const overlayPath = path.join(__dirname, '../renderer/overlay.html');
    if (fs.existsSync(overlayPath)) {
      overlayWindow.loadFile(overlayPath);
    } else {
      console.error('Overlay HTML not found, creating minimal UI');
      overlayWindow.loadURL('data:text/html,<html><body style="margin:0;background:transparent;"><div id="app" style="pointer-events:none;"></div></body></html>');
    }
    
    // DevTools for debugging (uncomment if needed)
    // overlayWindow.webContents.openDevTools({ mode: 'detach' });
    
    overlayWindow.on('closed', () => {
      overlayWindow = null;
    });
    
    return overlayWindow;
  } catch (error) {
    console.error('Failed to create overlay window:', error);
    return null;
  }
}

function toggleOverlay() {
  if (!overlayWindow) {
    overlayWindow = createOverlayWindow();
    if (!overlayWindow) return;
  }
  
  isOverlayVisible = !isOverlayVisible;
  
  try {
    overlayWindow.setIgnoreMouseEvents(!isOverlayVisible);
    
    if (isOverlayVisible) {
      overlayWindow.showInactive();
      if (overlayWindow.webContents) {
        overlayWindow.webContents.send('overlay-state', { visible: true });
      }
      console.log('Overlay shown');
    } else {
      overlayWindow.hide();
      if (overlayWindow.webContents) {
        overlayWindow.webContents.send('overlay-state', { visible: false });
      }
      console.log('Overlay hidden');
    }
  } catch (error) {
    console.error('Error toggling overlay:', error);
  }
}

async function captureScreenAndAnalyze(analysisType) {
  if (!overlayWindow) {
    console.log('Overlay window not ready');
    return;
  }
  
  try {
    // First check if backend is available
    const isBackendUp = await checkBackendStatus();
    if (!isBackendUp) {
      throw new Error('Backend not running on port 8000');
    }
    
    // Capture screen
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: screen.getPrimaryDisplay().size
    });
    
    if (sources.length === 0) {
      throw new Error('No screen source found');
    }
    
    const screenshot = sources[0].thumbnail.toDataURL();
    
    // Notify overlay
    if (overlayWindow.webContents) {
      overlayWindow.webContents.send('analysis-started', { 
        type: analysisType,
        timestamp: new Date().toISOString()
      });
    }
    
    // Prepare API endpoint
    const endpoints = {
      code: '/api/analyze/code',
      error: '/api/analyze/error',
      document: '/api/analyze/document'
    };
    
    const endpoint = endpoints[analysisType] || endpoints.code;
    
    // Call backend on PORT 8000
    console.log(`Calling backend: ${API_BASE_URL}${endpoint}`);
    const response = await axios.post(`${API_BASE_URL}${endpoint}`, {
      screenshot: screenshot,
      context: analysisType,
      timestamp: new Date().toISOString()
    }, {
      timeout: 30000
    });
    
    // Send result to overlay
    if (overlayWindow.webContents) {
      overlayWindow.webContents.send('analysis-result', {
        type: analysisType,
        result: response.data,
        success: true
      });
    }
    
  } catch (error) {
    console.error('Capture/Analysis failed:', error.message);
    
    // Send error to overlay
    if (overlayWindow && overlayWindow.webContents) {
      overlayWindow.webContents.send('analysis-error', { 
        error: error.message,
        type: analysisType
      });
    }
  }
}

// Setup IPC handlers
function setupIpcHandlers() {
  // Health check - PORT 8000
  ipcMain.handle('check-backend-health', async () => {
    return await checkBackendStatus();
  });
  
  // Capture and analyze
  ipcMain.handle('capture-and-analyze', async (event, analysisType) => {
    return await captureScreenAndAnalyze(analysisType);
  });
  
  // Toggle overlay
  ipcMain.handle('toggle-overlay', () => {
    toggleOverlay();
  });
  
  // Set click-through
  ipcMain.handle('set-click-through', (event, clickThrough) => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      try {
        overlayWindow.setIgnoreMouseEvents(clickThrough);
        return true;
      } catch (error) {
        console.error('Error setting click-through:', error);
        return false;
      }
    }
    return false;
  });
  
  // Backend status
  ipcMain.handle('get-backend-status', async () => {
    return await checkBackendStatus();
  });
}

// Register global shortcuts
function registerGlobalShortcuts() {
  try {
    // Toggle overlay
    globalShortcut.register('CommandOrControl+Shift+O', () => {
      toggleOverlay();
    });
    
    // Quick code analysis
    globalShortcut.register('CommandOrControl+Shift+C', () => {
      captureScreenAndAnalyze('code');
    });
    
    // Quick error analysis
    globalShortcut.register('CommandOrControl+Shift+E', () => {
      captureScreenAndAnalyze('error');
    });
    
    console.log('✅ Global shortcuts registered');
  } catch (error) {
    console.error('Failed to register shortcuts:', error);
  }
}

// Main app initialization
app.whenReady().then(() => {
  console.log('🚀 SightOS Overlay starting...');
  console.log('📡 Backend URL:', API_BASE_URL);
  
  // Create overlay window (hidden initially)
  overlayWindow = createOverlayWindow();
  if (overlayWindow) {
    overlayWindow.hide();
  }
  
  // Create system tray
  const tray = createTray();
  
  // Setup IPC handlers
  setupIpcHandlers();
  
  // Register global shortcuts
  registerGlobalShortcuts();
  
  // Log startup info
  console.log('\n✅ SightOS Overlay is running!');
  console.log('📋 Available Shortcuts:');
  console.log('   Ctrl+Shift+O - Toggle overlay visibility');
  console.log('   Ctrl+Shift+C - Quick code analysis');
  console.log('   Ctrl+Shift+E - Quick error analysis');
  console.log('💡 Click the system tray icon to show/hide overlay');
  console.log('\n⚠️  Make sure Python backend is running:');
  console.log('   cd python-backend && python app.py');
  
  // Check backend connection after a delay
  setTimeout(async () => {
    const isConnected = await checkBackendStatus();
    if (isConnected) {
      console.log('✅ Backend connection successful!');
    } else {
      console.log('❌ Backend not found on port 8000');
      console.log('   Please start the Python backend in another terminal');
    }
  }, 3000);
});

// Cleanup on quit
app.on('will-quit', () => {
  try {
    globalShortcut.unregisterAll();
  } catch (error) {
    console.error('Error unregistering shortcuts:', error);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle app activation (macOS)
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    overlayWindow = createOverlayWindow();
    if (overlayWindow) overlayWindow.hide();
  }
});