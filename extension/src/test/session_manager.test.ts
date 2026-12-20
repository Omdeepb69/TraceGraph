import * as assert from 'assert';
import * as fs from 'fs';
import { describe, it, before, after } from 'node:test';
import * as os from 'os';
import * as path from 'path';
import { SessionManager } from '../session/session_manager';
import { SessionData, TraceStreamHeader } from '../types';

describe('SessionManager Unit Tests', () => {
  let testBaseDir: string;
  let sessionManager: SessionManager;

  before(async () => {
    testBaseDir = path.join(os.tmpdir(), `tg_test_sessions_${Date.now()}`);
    await fs.promises.mkdir(testBaseDir, { recursive: true });
    sessionManager = new SessionManager(testBaseDir);
  });

  after(async () => {
    try {
      await fs.promises.rm(testBaseDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  });

  it('should save and load a session atomically', async () => {
    const sessionId = 'session_101';
    const sessionData: SessionData = {
      metadata: {
        sessionId,
        timestamp: 1690000000000,
        targetFile: '/workspace/script.py',
        totalSteps: 15,
        status: 'completed',
      },
      payloads: [
        {
          type: 'header',
          total_steps: 15,
          stdout: 'Execution start\n',
        } as TraceStreamHeader,
        {
          type: 'footer',
          total_steps: 15,
          status: 'completed',
        },
      ],
      stdout: 'Execution start\n',
    };

    const returnedId = await sessionManager.saveSession(sessionData);
    assert.strictEqual(returnedId, sessionId);

    // Verify file exists on disk
    const traceFile = path.join(testBaseDir, sessionId, 'trace.json');
    assert.ok(fs.existsSync(traceFile));

    // Verify no temporary files remain in the directory
    const dirFiles = await fs.promises.readdir(path.join(testBaseDir, sessionId));
    const tmpFiles = dirFiles.filter((f) => f.startsWith('.tmp_'));
    assert.strictEqual(tmpFiles.length, 0);

    // Load and verify
    const loaded = await sessionManager.loadSession(sessionId);
    assert.strictEqual(loaded.metadata.sessionId, sessionId);
    assert.strictEqual(loaded.metadata.targetFile, '/workspace/script.py');
    assert.strictEqual(loaded.metadata.totalSteps, 15);
    assert.strictEqual(loaded.payloads.length, 2);
    assert.strictEqual(loaded.stdout, 'Execution start\n');
  });

  it('should list historical sessions sorted descending by timestamp', async () => {
    const s1: SessionData = {
      metadata: {
        sessionId: 'session_old',
        timestamp: 1000,
        targetFile: 'old.py',
        totalSteps: 5,
        status: 'completed',
      },
      payloads: [],
      stdout: '',
    };

    const s2: SessionData = {
      metadata: {
        sessionId: 'session_new',
        timestamp: 9000,
        targetFile: 'new.py',
        totalSteps: 20,
        status: 'completed',
      },
      payloads: [],
      stdout: '',
    };

    await sessionManager.saveSession(s1);
    await sessionManager.saveSession(s2);

    const sessions = await sessionManager.listSessions();
    assert.ok(sessions.length >= 2);

    // Newest session first
    const s2Index = sessions.findIndex((s) => s.sessionId === 'session_new');
    const s1Index = sessions.findIndex((s) => s.sessionId === 'session_old');
    assert.ok(s2Index < s1Index);
  });

  it('should replay a historical session into a ProcessResult structure', async () => {
    const sessionId = 'session_replay';
    const sessionData: SessionData = {
      metadata: {
        sessionId,
        timestamp: 2000,
        targetFile: 'replay.py',
        totalSteps: 3,
        status: 'completed',
      },
      payloads: [
        { type: 'header', total_steps: 3, stdout: 'Hello\n' },
        { type: 'footer', total_steps: 3, status: 'completed' },
      ],
      stdout: 'Hello\n',
    };

    await sessionManager.saveSession(sessionData);

    const processResult = await sessionManager.replaySession(sessionId);
    assert.strictEqual(processResult.totalSteps, 3);
    assert.strictEqual(processResult.stdout, 'Hello\n');
    assert.strictEqual(processResult.exitCode, 0);
    assert.strictEqual(processResult.payloads.length, 2);
    assert.strictEqual(processResult.header?.type, 'header');
  });

  it('should delete a session directory cleanly', async () => {
    const sessionId = 'session_to_delete';
    await sessionManager.saveSession({
      metadata: {
        sessionId,
        timestamp: 3000,
        targetFile: 'delete_me.py',
        totalSteps: 1,
        status: 'completed',
      },
      payloads: [],
      stdout: '',
    });

    const deleted = await sessionManager.deleteSession(sessionId);
    assert.strictEqual(deleted, true);

    const exists = fs.existsSync(path.join(testBaseDir, sessionId));
    assert.strictEqual(exists, false);

    // Deleting again should return false
    const deleteAgain = await sessionManager.deleteSession(sessionId);
    assert.strictEqual(deleteAgain, false);
  });

  it('should throw clear error when loading non-existent session', async () => {
    await assert.rejects(
      async () => {
        await sessionManager.loadSession('non_existent_session_xyz');
      },
      {
        message: /Session not found: non_existent_session_xyz/,
      }
    );
  });
});
