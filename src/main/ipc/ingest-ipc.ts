/**
 * Ingest IPC Handlers — Phase 8
 * Bridges renderer → main for file/URL ingest operations.
 */
import { ipcMain, dialog } from 'electron';
import { getDatabase } from '../services/database';
import { ingestFile, ingestUrl, isSupportedFile } from '../services/ingest';
import type { IngestResult } from '../services/ingest';

/**
 * Register ingest-related IPC handlers. Call once from main.ts.
 */
export function registerIngestHandlers(): void {
  // ── Ingest: single file ──
  ipcMain.handle('ingest-file', async (_event, filePath: string): Promise<IngestResult> => {
    const db = getDatabase();
    return ingestFile(db, filePath);
  });

  // ── Ingest: multiple files (from drag-and-drop) ──
  ipcMain.handle('ingest-files', async (_event, filePaths: string[]): Promise<IngestResult[]> => {
    const db = getDatabase();
    const results: IngestResult[] = [];

    for (const filePath of filePaths) {
      const result = await ingestFile(db, filePath);
      results.push(result);
    }

    return results;
  });

  // ── Ingest: URL ──
  ipcMain.handle('ingest-url', async (_event, url: string): Promise<IngestResult> => {
    const db = getDatabase();
    return ingestUrl(db, url);
  });

  // ── Ingest: open file dialog ──
  ipcMain.handle('ingest-dialog', async (): Promise<IngestResult[]> => {
    const db = getDatabase();
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Supported Files',
          extensions: [
            'md', 'markdown', 'txt',
            'pdf',
            'docx', 'doc',
            'pptx', 'ppt',
            'xlsx', 'xls',
            'html', 'htm',
            'eml', 'mbox',
            'mp3', 'm4a', 'wav', 'ogg',
            'zip',
          ],
        },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return [];
    }

    const results: IngestResult[] = [];
    for (const filePath of result.filePaths) {
      const ingestResult = await ingestFile(db, filePath);
      results.push(ingestResult);
    }

    return results;
  });

  // ── Ingest: check if file is supported ──
  ipcMain.handle('ingest-supported', async (_event, filePath: string): Promise<boolean> => {
    return isSupportedFile(filePath);
  });

  console.log('[ingest-ipc] Handlers registered');
}
