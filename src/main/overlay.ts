/**
 * Post-it Overlay Window
 * Frameless, alwaysOnTop, 15-word surface hard rule.
 * Tap to expand full response.
 */
import { BrowserWindow, screen } from 'electron';
import * as path from 'path';

const candidates = [
  path.join(__dirname, '..', '..', 'renderer', 'overlay.html'),
  path.join(__dirname, '..', '..', '..', 'src', 'renderer', 'overlay.html'),
  path.join(__dirname, '..', '..', '..', '..', 'src', 'renderer', 'overlay.html'),
];
const fs = require('fs');
const overlayHtmlPath: string | undefined = candidates.find((p: string) => fs.existsSync(p));

export function isOverlayAvailable(): boolean {
  return !!overlayHtmlPath;
}

let overlayWindow: BrowserWindow | null = null;

/**
 * Truncate text to 15 words maximum.
 * This is a HARD RULE — the overlay surface MUST be 15 words or fewer.
 */
export function truncateTo15Words(text: string): { surface: string; truncated: boolean } {
  const firstLine = text.split('\n')[0].trim();
  const words = firstLine.split(/\s+/);
  if (words.length <= 15) {
    return { surface: firstLine, truncated: words.length < text.split(/\s+/).length };
  }
  return {
    surface: words.slice(0, 15).join(' ') + '...',
    truncated: true
  };
}

export function createOverlayWindow(): BrowserWindow {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    return overlayWindow;
  }

  const display = screen.getPrimaryDisplay();
  const { width: screenWidth } = display.workAreaSize;

  overlayWindow = new BrowserWindow({
    width: 380,
    height: 80,
    x: screenWidth - 400,
    y: 20,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: (() => {
        const fs = require('fs');
        const c1 = path.join(__dirname, 'overlay-preload.js');
        const c2 = path.join(__dirname, '..', '..', 'src', 'main', 'overlay-preload.js');
        const c3 = path.join(__dirname, '..', '..', '..', 'src', 'main', 'overlay-preload.js');
        return [c1, c2, c3].find(p => fs.existsSync(p)) || c1;
      })()
    }
  });

  overlayWindow.setVisibleOnAllWorkspaces(true);
  overlayWindow.setAlwaysOnTop(true, 'floating');

  // Load the overlay HTML
  if (overlayHtmlPath) {
    overlayWindow.loadFile(overlayHtmlPath);
  } else {
    overlayWindow.loadURL('http://localhost:5173/overlay.html');
  }

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });

  return overlayWindow;
}

/**
 * Show a response in the overlay.
 * Surface text is always 15 words or fewer.
 */
export function showOverlayResponse(fullResponse: string): void {
  const win = createOverlayWindow();
  const { surface, truncated } = truncateTo15Words(fullResponse);

  win.webContents.send('overlay-response', {
    surface,
    full: fullResponse,
    truncated
  });

  // Resize based on whether expanded
  win.setSize(380, 80);
  win.show();
}

/**
 * Show recording indicator (pulsing blue dot).
 */
export function showRecordingIndicator(): void {
  const win = createOverlayWindow();
  win.webContents.send('overlay-recording', { recording: true });
  win.setSize(380, 40);
  win.show();
}

/**
 * Hide recording indicator.
 */
export function hideRecordingIndicator(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('overlay-recording', { recording: false });
  }
}

/**
 * Expand the overlay to show full response.
 */
export function expandOverlay(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setSize(380, 320);
    overlayWindow.webContents.send('overlay-expand', {});
  }
}

/**
 * Collapse the overlay back to surface view.
 */
export function collapseOverlay(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setSize(380, 80);
    overlayWindow.webContents.send('overlay-collapse', {});
  }
}

/**
 * Hide the overlay window.
 */
export function hideOverlay(): void {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.hide();
  }
}

export function getOverlayWindow(): BrowserWindow | null {
  return overlayWindow;
}
