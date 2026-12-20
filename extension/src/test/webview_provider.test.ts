import * as assert from 'assert';
import { describe, it } from 'node:test';
import { MessageProtocolRouter, TraceGraphWebviewProvider } from '../views/webview_provider';

describe('Webview Protocol & Provider Unit Tests', () => {
  it('should format host messages correctly', () => {
    const payloadMsg = MessageProtocolRouter.formatHostMessage('TRACE_PAYLOAD', { step: 5 });
    assert.strictEqual(payloadMsg.command, 'TRACE_PAYLOAD');
    assert.strictEqual(payloadMsg.data.step, 5);

    const lineMsg = MessageProtocolRouter.formatHostMessage('LINE_HIGHLIGHT', { lineNumber: 42 });
    assert.strictEqual(lineMsg.command, 'LINE_HIGHLIGHT');
    assert.strictEqual(lineMsg.data.lineNumber, 42);
  });

  it('should parse valid webview inbound messages and reject invalid commands', () => {
    const stepMsg = MessageProtocolRouter.parseWebviewMessage({ command: 'STEP_TO', data: { step: 10 } });
    assert.ok(stepMsg !== null);
    assert.strictEqual(stepMsg?.command, 'STEP_TO');
    assert.strictEqual(stepMsg?.data.step, 10);

    const invalidMsg = MessageProtocolRouter.parseWebviewMessage({ command: 'UNKNOWN_COMMAND' });
    assert.strictEqual(invalidMsg, null);

    const nullMsg = MessageProtocolRouter.parseWebviewMessage(null);
    assert.strictEqual(nullMsg, null);
  });

  it('should load only its own bundle, under a policy that blocks everything else', () => {
    const provider = new TraceGraphWebviewProvider('/ext/webview');
    const html = provider.getHtmlForWebview('vscode-resource:', (name) => `vscode-resource:/${name}`);

    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('<div id="root">'));
    assert.ok(html.includes('href="vscode-resource:/main.css"'));
    const nonce = /script-src 'nonce-([0-9a-f]{32})'/.exec(html)?.[1];
    assert.ok(nonce);
    assert.ok(html.includes(`<script nonce="${nonce}" src="vscode-resource:/main.js">`));
    assert.ok(html.includes("default-src 'none'"));
  });
});
