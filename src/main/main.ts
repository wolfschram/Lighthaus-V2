/**
 * Lighthaus v2 — Main Electron Process
 * Wires: global hotkey (Cmd+Shift+Space), PTT, overlay, recording pipeline.
 */
import { app, globalShortcut, ipcMain, BrowserWindow } from 'electron';
import * as path from 'path';
import { loadEnv, getAnthropicApiKey } from './services/env';
import { openDatabase, closeDatabase, getDatabase } from './services/database';
import { startPTT, stopPTT, queryWithContext, isPTTRecording } from './services/push-to-talk';
import {
  createOverlayWindow,
  isOverlayAvailable,
  showOverlayResponse,
  showRecordingIndicator,
  hideRecordingIndicator,
  expandOverlay,
  collapseOverlay,
  hideOverlay
} from './overlay';
import { registerIpcHandlers } from './ipc/handlers';
import { registerIngestHandlers } from './ipc/ingest-ipc';
import { startInboxWatch, stopInboxWatch } from './services/ingest';

// Load environment variables
loadEnv();

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): BrowserWindow {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    backgroundColor: '#0C0B0F',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    }
  });

  // Load Vite dev server in development, built index.html in production
  const isDev = !app.isPackaged;
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

/**
 * Register Cmd+Shift+Space as push-to-talk hotkey.
 * Hold to record, release to send.
 *
 * Note: Electron globalShortcut fires on keydown only — it cannot detect keyup.
 * So we use a toggle approach: first press starts, second press stops.
 */
function registerPTTHotkey(): boolean {
  const registered = globalShortcut.register('CommandOrControl+Shift+Space', async () => {
    if (isPTTRecording()) {
      // Second press — stop recording, process query
      hideRecordingIndicator();

      const result = await stopPTT();
      if (!result.success || !result.text) {
        showOverlayResponse(result.error || 'No speech detected');
        return;
      }

      const query = result.text.trim();
      if (query.length < 2) {
        showOverlayResponse('No speech detected');
        return;
      }

      try {
        const db = getDatabase();
        const response = await queryWithContext(query, db);
        showOverlayResponse(response);
      } catch (err: any) {
        showOverlayResponse(`Error: ${err.message}`);
      }
    } else {
      // First press — start recording
      const result = startPTT();
      if (result.success) {
        showRecordingIndicator();
      } else {
        showOverlayResponse(`Recording error: ${result.error}`);
      }
    }
  });

  if (!registered) {
    console.error('[main] Failed to register Cmd+Shift+Space hotkey — may conflict with another app');
    return false;
  }

  console.log('[main] PTT hotkey registered: Cmd+Shift+Space');
  return true;
}

// IPC handlers for overlay expand/collapse
ipcMain.on('overlay-expand-request', () => {
  expandOverlay();
});

ipcMain.on('overlay-collapse-request', () => {
  collapseOverlay();
});

// App lifecycle
app.whenReady().then(() => {
  // Initialize database
  openDatabase();

  // Register IPC handlers before creating windows
  registerIpcHandlers();
  registerIngestHandlers();

  // Start inbox folder watch
  startInboxWatch(getDatabase());

  // Create windows
  createMainWindow();
  // Only create overlay if the HTML file exists — avoids black bar on screen
  if (isOverlayAvailable()) {
    try { createOverlayWindow(); } catch (err: any) {
      console.warn('[main] Overlay window failed:', err.message);
    }
  } else {
    console.log('[main] Overlay skipped — overlay.html not found');
  }

  // Register PTT hotkey
  registerPTTHotkey();

  console.log('[main] Lighthaus v2 started');
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  stopInboxWatch();
  closeDatabase();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});
