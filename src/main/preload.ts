/**
 * Main Window Preload Script
 * Exposes window.lighthaus via contextBridge for renderer IPC access.
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electron', {
  ipcRenderer: {
    invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
  },
});

contextBridge.exposeInMainWorld('lighthaus', {
  brain: {
    search: (query: string) =>
      ipcRenderer.invoke('brain-search', query),
    addItem: (type: string, content: string, confidence?: number, speaker?: string) =>
      ipcRenderer.invoke('brain-add-item', type, content, confidence, speaker),
    getPromises: (status: string) =>
      ipcRenderer.invoke('get-promises', status),
    getProjects: (status: string) =>
      ipcRenderer.invoke('get-projects', status),
    addProject: (name: string, importance: number) =>
      ipcRenderer.invoke('add-project', name, importance),
    getTodayBrief: () =>
      ipcRenderer.invoke('get-today-brief'),
    getPerson: (name: string) =>
      ipcRenderer.invoke('get-person', name),
    markResolved: (id: string) =>
      ipcRenderer.invoke('mark-resolved', id),
    getSessions: (limit: number) =>
      ipcRenderer.invoke('get-sessions', limit),
    deleteSession: (id: string) =>
      ipcRenderer.invoke('delete-session', id),
    getUnextractedSessions: () =>
      ipcRenderer.invoke('get-unextracted-sessions'),
    getAccountabilityQueue: () =>
      ipcRenderer.invoke('get-accountability-queue'),
  },
  gmail: {
    getMessages: (query?: string, limit?: number) =>
      ipcRenderer.invoke('gmail-messages', query, limit),
    getMessage: (id: string) =>
      ipcRenderer.invoke('gmail-get-message', id),
    sendMessage: (opts: any) =>
      ipcRenderer.invoke('gmail-send-message', opts),
    trashMessage: (id: string) =>
      ipcRenderer.invoke('gmail-trash-message', id),
    markRead: (id: string) =>
      ipcRenderer.invoke('gmail-mark-read', id),
  },
  calendar: {
    getToday: () =>
      ipcRenderer.invoke('calendar-today'),
    getUpcoming: (days?: number) =>
      ipcRenderer.invoke('calendar-upcoming', days),
    createEvent: (opts: any) =>
      ipcRenderer.invoke('calendar-create-event', opts),
    deleteEvent: (calendarId: string, eventId: string) =>
      ipcRenderer.invoke('calendar-delete-event', calendarId, eventId),
  },
  recording: {
    getStatus: () =>
      ipcRenderer.invoke('recording-status'),
    setMode: (mode: string) =>
      ipcRenderer.invoke('set-recording-mode', mode),
  },
  auth: {
    startGoogle: () => ipcRenderer.invoke('google-auth-start'),
  },
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  },
  stats: {
    get: () => ipcRenderer.invoke('get-stats'),
  },
  ingest: {
    file: (filePath: string) =>
      ipcRenderer.invoke('ingest-file', filePath),
    files: (filePaths: string[]) =>
      ipcRenderer.invoke('ingest-files', filePaths),
    url: (url: string) =>
      ipcRenderer.invoke('ingest-url', url),
    dialog: () =>
      ipcRenderer.invoke('ingest-dialog'),
    isSupported: (filePath: string) =>
      ipcRenderer.invoke('ingest-supported', filePath),
  },
});
