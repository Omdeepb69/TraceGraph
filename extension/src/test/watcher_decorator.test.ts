import * as assert from 'assert';
import { describe, it } from 'node:test';
import { computeLineRange } from '../views/decorator';
import { DocumentWatcher } from '../watcher/document_watcher';

describe('DocumentWatcher & LineDecorator Unit Tests', () => {
  it('should debounce rapid document change edits', async () => {
    let triggerCount = 0;
    let lastFile = '';

    const watcher = new DocumentWatcher(
      (filePath: string) => {
        triggerCount++;
        lastFile = filePath;
      },
      50,
      true
    );

    watcher.onDocumentChanged('solution.py', true);
    watcher.onDocumentChanged('solution.py', true);
    watcher.onDocumentChanged('solution.py', true);

    assert.strictEqual(triggerCount, 0);

    await new Promise((r) => setTimeout(r, 120));

    assert.strictEqual(triggerCount, 1);
    assert.strictEqual(lastFile, 'solution.py');
    watcher.dispose();
  });

  it('should ignore document edits when autoRun is disabled', async () => {
    let triggerCount = 0;

    const watcher = new DocumentWatcher(
      () => {
        triggerCount++;
      },
      50,
      false
    );

    watcher.onDocumentChanged('solution.py', true);
    await new Promise((r) => setTimeout(r, 100));

    assert.strictEqual(triggerCount, 0);
    watcher.dispose();
  });

  it('should compute 0-based line ranges correctly', () => {
    const range = computeLineRange(18, 45);
    assert.strictEqual(range.startLine, 17);
    assert.strictEqual(range.startChar, 0);
    assert.strictEqual(range.endLine, 17);
    assert.strictEqual(range.endChar, 45);
  });
});
