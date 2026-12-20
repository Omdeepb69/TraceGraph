import * as assert from 'assert';
import { describe, it } from 'node:test';
import * as path from 'path';
import { ProcessManager } from '../runner/process_manager';

describe('ProcessManager Unit Tests', () => {
  it('should spawn python CLI runner and stream JSONL payloads', async () => {
    const manager = new ProcessManager();
    const targetFile = path.resolve(__dirname, '../../../tests/test_tracer.py');
    const projectRoot = path.resolve(__dirname, '../../..');

    const result = await manager.execute({
      targetFilePath: targetFile,
      timeoutSeconds: 2.0,
      maxSteps: 50,
      cwd: projectRoot,
    });

    assert.strictEqual(result.exitCode, 0);
    assert.strictEqual(result.error, undefined);
    assert.ok(result.payloads.length >= 3);
    assert.strictEqual(result.payloads[0].type, 'header');
    assert.strictEqual(result.payloads[result.payloads.length - 1].type, 'footer');
  });

  it('should stop process cleanly when stop() is invoked', async () => {
    const manager = new ProcessManager();
    const targetFile = path.resolve(__dirname, '../../../tests/test_tracer.py');
    const projectRoot = path.resolve(__dirname, '../../..');

    const execPromise = manager.execute({
      targetFilePath: targetFile,
      timeoutSeconds: 10.0,
      maxSteps: 1000,
      cwd: projectRoot,
    });

    manager.stop();
    const result = await execPromise;
    assert.strictEqual(manager.isRunning(), false);
  });
});
