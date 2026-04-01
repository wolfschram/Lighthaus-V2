/**
 * Overlay Preload Script
 * Exposes safe IPC bridge for the overlay window.
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  onOverlayResponse: (callback: (data: any) => void) => {
    ipcRenderer.on('overlay-response', (_, data) => callback(data));
  },
  onOverlayRecording: (callback: (data: any) => void) => {
    ipcRenderer.on('overlay-recording', (_, data) => callback(data));
  },
  onOverlayExpand: (callback: () => void) => {
    ipcRenderer.on('overlay-expand', () => callback());
  },
  onOverlayCollapse: (callback: () => void) => {
    ipcRenderer.on('overlay-collapse', () => callback());
  },
  expandOverlay: () => {
    ipcRenderer.send('overlay-expand-request');
  },
  collapseOverlay: () => {
    ipcRenderer.send('overlay-collapse-request');
  }
});
