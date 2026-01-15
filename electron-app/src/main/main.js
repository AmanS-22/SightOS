const { app, BrowserWindow, ipcMain, globalShortcut, screen, dialog } = require('electron');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');

// Configuration
const config = {
  backendPort: 8000,
  backendHost: '127.0.0.1', // Fixed: Use 127.0.0.1 instead of localhost
  wsPort: 8001,
  captureHotkey: 'Ctrl+Shift+S',
  queryHotkey: 'Ctrl+Shift+Q'
};

let mainWindow;
let overlayWindow;
let wsServer;
let backendReady = false;

// Check if backend is running
async function checkBackend() {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: config.backendHost,
      port: config.backendPort,
      path: '/health',
      method: 'GET',
      timeout: 3000
    }, (res) => {
      console.log(`✓ Backend health check: ${res.statusCode}`);
      resolve(true);
    });
    
    req.on('error', (err) => {
      console.log(`✗ Backend not reachable: ${err.code}`);
      resolve(false);
    });
    
    req.on('timeout', () => {
      console.log('✗ Backend health check timeout');
      req.destroy();
      resolve(false);
    });
    
    req.end();
  });
}

// Create main window (hidden)
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 600,
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWindow.hide();
  
  // Dev tools in development
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

// Create overlay chat window
function createOverlayWindow() {
  overlayWindow = new BrowserWindow({
    width: 400,
    height: 500,
    x: screen.getPrimaryDisplay().workAreaSize.width - 420,
    y: 100,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  overlayWindow.loadFile(path.join(__dirname, '../renderer/overlay.html'));
  overlayWindow.setIgnoreMouseEvents(false);
  overlayWindow.hide();
}

// Setup WebSocket server
function setupWebSocketServer() {
  wsServer = new WebSocket.Server({ port: config.wsPort });
  console.log(`✓ WebSocket server running on port ${config.wsPort}`);

  wsServer.on('connection', (ws) => {
    console.log('WebSocket client connected');
    
    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message);
        handleWebSocketMessage(data, ws);
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });
  });
}

function handleWebSocketMessage(data, ws) {
  switch (data.type) {
    case 'ocr_result':
      if (overlayWindow?.webContents) {
        overlayWindow.webContents.send('ocr-data', data);
      }
      break;
    case 'llm_response':
      if (overlayWindow?.webContents) {
        overlayWindow.webContents.send('ai-response', data);
      }
      break;
    case 'content_type':
      if (overlayWindow?.webContents) {
        overlayWindow.webContents.send('content-detected', data);
      }
      break;
  }
}

// IPC Handlers - FIXED VERSION
ipcMain.handle('capture-screen', async () => {
  const { desktopCapturer, screen: electronScreen } = require('electron');
  
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: electronScreen.getPrimaryDisplay().size
    });

    return sources[0]?.thumbnail?.toPNG() || null;
  } catch (error) {
    console.error('Screen capture failed:', error);
    return null;
  }
});

ipcMain.handle('capture-region', async (event, rect) => {
  const { desktopCapturer, nativeImage } = require('electron');
  
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: screen.getPrimaryDisplay().size
    });

    if (!sources[0]?.thumbnail) {
      throw new Error('No screen source available');
    }

    const fullImage = nativeImage.createFromBuffer(sources[0].thumbnail.toPNG());
    const croppedImage = fullImage.crop({
      x: Math.max(0, rect.x),
      y: Math.max(0, rect.y),
      width: Math.max(10, rect.width),
      height: Math.max(10, rect.height)
    });

    return croppedImage.toPNG();
  } catch (error) {
    console.error('Region capture failed:', error);
    return null;
  }
});

// FIXED: Use Node.js http module instead of fetch
ipcMain.handle('send-to-backend', async (event, { image, query, options }) => {
  return new Promise((resolve) => {
    try {
      const base64Image = image ? image.toString('base64') : null;
      const payload = {
        query: query || '',
        options: options || {}
      };
      
      if (base64Image) {
        payload.image = base64Image;
      }
      
      const postData = JSON.stringify(payload);
      
      const req = http.request({
        hostname: config.backendHost,
        port: config.backendPort,
        path: '/api/analyze',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        },
        timeout: 30000
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const jsonData = JSON.parse(data);
            console.log(`✓ Backend response received (${res.statusCode})`);
            resolve(jsonData);
          } catch (e) {
            console.error('Failed to parse backend response:', e);
            resolve({ 
              error: 'Invalid response from backend',
              answer: "The backend returned an invalid response."
            });
          }
        });
      });
      
      req.on('error', (error) => {
        console.error('✗ Backend request failed:', error.message);
        resolve({ 
          error: 'Backend request failed',
          answer: `Cannot connect to backend at ${config.backendHost}:${config.backendPort}. Make sure Python backend is running.`
        });
      });
      
      req.on('timeout', () => {
        console.error('✗ Backend request timeout');
        req.destroy();
        resolve({ 
          error: 'Backend request timeout',
          answer: "Backend is taking too long to respond."
        });
      });
      
      req.write(postData);
      req.end();
      
    } catch (error) {
      console.error('Error in send-to-backend:', error);
      resolve({ 
        error: 'Internal error',
        answer: "An internal error occurred."
      });
    }
  });
});

ipcMain.handle('get-config', () => config);

ipcMain.on('show-overlay', () => {
  if (overlayWindow) {
    overlayWindow.show();
    overlayWindow.focus();
  }
});

ipcMain.on('hide-overlay', () => {
  if (overlayWindow) {
    overlayWindow.hide();
  }
});

ipcMain.on('show-main', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
});

// Global shortcuts
function registerShortcuts() {
  const captureRegistered = globalShortcut.register(config.captureHotkey, () => {
    console.log('Capture hotkey pressed');
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  const queryRegistered = globalShortcut.register(config.queryHotkey, () => {
    console.log('Query hotkey pressed');
    if (overlayWindow) {
      overlayWindow.show();
      overlayWindow.focus();
      if (overlayWindow.webContents) {
        overlayWindow.webContents.send('focus-chat-input');
      }
    }
  });

  console.log('Shortcuts registered:', { capture: captureRegistered, query: queryRegistered });
}

// Wait for backend to be ready
async function waitForBackend() {
  console.log('Waiting for backend to be ready...');
  
  let attempts = 0;
  const maxAttempts = 30;
  
  while (attempts < maxAttempts) {
    attempts++;
    
    const isRunning = await checkBackend();
    
    if (isRunning) {
      console.log(`✓ Backend is ready! (attempt ${attempts}/${maxAttempts})`);
      backendReady = true;
      
      if (overlayWindow?.webContents) {
        overlayWindow.webContents.send('backend-ready');
      }
      
      return true;
    }
    
    console.log(`Waiting for backend... (attempt ${attempts}/${maxAttempts})`);
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.error('✗ Backend not ready after maximum attempts');
  
  dialog.showErrorBox(
    'Backend Connection Failed',
    `Could not connect to Python backend at ${config.backendHost}:${config.backendPort}\n\n` +
    'Please make sure:\n' +
    '1. Python backend is running (python main.py)\n' +
    '2. No firewall is blocking port 8000\n' +
    '3. Try running backend first, then start Electron'
  );
  
  return false;
}

// App lifecycle
app.whenReady().then(async () => {
  console.log('🚀 Starting SightOS...');
  
  // Create windows
  createMainWindow();
  createOverlayWindow();
  
  // Setup WebSocket
  setupWebSocketServer();
  
  // Wait a moment for windows to initialize
  setTimeout(async () => {
    // Check if backend is already running
    const backendRunning = await checkBackend();
    
    if (backendRunning) {
      console.log('✓ Backend is already running');
      backendReady = true;
      registerShortcuts();
      
      if (overlayWindow?.webContents) {
        overlayWindow.webContents.send('backend-ready');
      }
    } else {
      console.log('⚠ Backend not detected, starting wait...');
      waitForBackend().then((ready) => {
        if (ready) {
          registerShortcuts();
        }
      });
    }
  }, 1000);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (wsServer) {
    wsServer.close();
  }
});