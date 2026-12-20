/**
 * Session storage manager handling local trace persistence in .tracegraph/sessions/<sessionId>/trace.json.
 */

import * as fs from 'fs';
import * as path from 'path';
import { ProcessResult, SessionData, SessionMetadata, TraceStreamHeader } from '../types';

export class SessionManager {
  private baseDir: string;

  constructor(customBaseDir?: string) {
    if (customBaseDir) {
      this.baseDir = customBaseDir;
    } else {
      let workspaceRoot: string | undefined;
      try {
        const vscode = require('vscode');
        workspaceRoot = vscode.workspace?.workspaceFolders?.[0]?.uri?.fsPath;
      } catch {
        // Fallback for execution outside VS Code Extension Host
      }
      const root = workspaceRoot || process.cwd();
      this.baseDir = path.join(root, '.tracegraph', 'sessions');
    }
  }

  public getBaseDir(): string {
    return this.baseDir;
  }

  /** Session ids arrive from the webview, so they must not be able to leave the base folder. */
  private sessionDir(sessionId: string): string {
    if (!/^[\w-]+$/.test(sessionId)) {
      throw new Error(`Invalid session id: ${sessionId}`);
    }
    return path.join(this.baseDir, sessionId);
  }

  /**
   * Saves execution trace session atomically to disk.
   */
  public async saveSession(sessionData: SessionData): Promise<string> {
    const timestamp = sessionData.metadata.timestamp || Date.now();
    const sessionId = sessionData.metadata.sessionId || `${timestamp}`;
    const sessionDir = this.sessionDir(sessionId);

    await fs.promises.mkdir(sessionDir, { recursive: true });

    const targetFile = path.join(sessionDir, 'trace.json');
    const tempFile = path.join(
      sessionDir,
      `.tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.json`
    );

    const payload = JSON.stringify(sessionData, null, 2);

    // Atomic write via temporary file
    await fs.promises.writeFile(tempFile, payload, 'utf-8');
    await fs.promises.rename(tempFile, targetFile);

    return sessionId;
  }

  /**
   * Loads a saved execution trace session from disk.
   */
  public async loadSession(sessionId: string): Promise<SessionData> {
    const targetFile = path.join(this.sessionDir(sessionId), 'trace.json');

    try {
      const content = await fs.promises.readFile(targetFile, 'utf-8');
      const parsed: SessionData = JSON.parse(content);
      if (!parsed || !parsed.metadata || !Array.isArray(parsed.payloads)) {
        throw new Error(`Invalid session data schema in: ${targetFile}`);
      }
      return parsed;
    } catch (err: any) {
      if (err.code === 'ENOENT') {
        throw new Error(`Session not found: ${sessionId}`);
      }
      throw err;
    }
  }

  /**
   * Lists all saved historical trace sessions sorted descending by timestamp.
   */
  public async listSessions(): Promise<SessionMetadata[]> {
    try {
      const exists = fs.existsSync(this.baseDir);
      if (!exists) {
        return [];
      }

      const entries = await fs.promises.readdir(this.baseDir, { withFileTypes: true });
      const sessionDirs = entries.filter((e) => e.isDirectory());

      const results: SessionMetadata[] = [];

      for (const dir of sessionDirs) {
        const traceFile = path.join(this.baseDir, dir.name, 'trace.json');
        try {
          if (fs.existsSync(traceFile)) {
            const content = await fs.promises.readFile(traceFile, 'utf-8');
            const data: SessionData = JSON.parse(content);
            if (data?.metadata) {
              results.push(data.metadata);
            }
          }
        } catch {
          // Skip corrupted or unreadable session files
        }
      }

      // Sort newest first
      return results.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    } catch {
      return [];
    }
  }

  /**
   * Deletes a trace session directory.
   */
  public async deleteSession(sessionId: string): Promise<boolean> {
    const sessionDir = this.sessionDir(sessionId);
    try {
      if (fs.existsSync(sessionDir)) {
        await fs.promises.rm(sessionDir, { recursive: true, force: true });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Replays a historical session into a ProcessResult structure for replay.
   */
  public async replaySession(sessionId: string): Promise<ProcessResult> {
    const sessionData = await this.loadSession(sessionId);

    const header = sessionData.payloads.find((p) => p.type === 'header') as
      | TraceStreamHeader
      | undefined;

    return {
      header,
      payloads: sessionData.payloads,
      totalSteps: sessionData.metadata.totalSteps,
      stdout: sessionData.stdout,
      error: sessionData.metadata.error,
      exitCode: sessionData.metadata.status === 'completed' ? 0 : 1,
    };
  }
}
