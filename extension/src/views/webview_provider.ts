/**
 * Webview Panel Controller managing Webview lifecycle and bi-directional message routing.
 */

import { randomBytes } from 'crypto';
import * as path from 'path';
import { HostMessagePayload, TraceStreamPayload, WebviewMessagePayload } from '../types';

export class MessageProtocolRouter {
  /**
   * Formats an outbound host message object for the Webview.
   */
  public static formatHostMessage(
    command:
      | 'TRACE_PAYLOAD'
      | 'TRACE_BATCH'
      | 'LINE_HIGHLIGHT'
      | 'STATUS_UPDATE'
      | 'SESSION_LIST'
      | 'SESSION_LOADED'
      | 'EXAMPLE_LIST'
      | 'PLAYER_COMMAND',
    data: any
  ): HostMessagePayload {
    return { command, data };
  }

  /**
   * Validates and parses an inbound Webview message object.
   */
  public static parseWebviewMessage(rawMessage: any): WebviewMessagePayload | null {
    if (!rawMessage || typeof rawMessage !== 'object' || !rawMessage.command) {
      return null;
    }
    const validCommands = [
      'READY',
      'OPEN_EXAMPLE',
      'STEP_TO',
      'RUN_REQUEST',
      'STOP_REQUEST',
      'TOGGLE_AUTO_RUN',
      'PIN_VARIABLE',
      'LOAD_SESSION',
      'LIST_SESSIONS',
      'DELETE_SESSION',
    ];
    if (!validCommands.includes(rawMessage.command)) {
      return null;
    }
    return {
      command: rawMessage.command,
      data: rawMessage.data,
    };
  }
}

export class TraceGraphWebviewProvider {
  private panel: any = null;
  private isReady = false;
  private waiting: HostMessagePayload[] = [];
  private messageHandlers: Array<(msg: WebviewMessagePayload) => void> = [];

  constructor(private readonly webviewDir: string) {}

  public createOrShowPanel(): any {
    // Required lazily so this module can be unit-tested outside VS Code.
    const vscode = require('vscode');
    if (this.panel) {
      this.panel.reveal(undefined, true);
      return this.panel;
    }

    this.isReady = false;
    this.panel = vscode.window.createWebviewPanel(
      'tracegraphView',
      'TraceGraph',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.file(this.webviewDir)],
      }
    );
    const asset = (name: string) =>
      this.panel.webview.asWebviewUri(vscode.Uri.file(path.join(this.webviewDir, name))).toString();
    this.panel.webview.html = this.getHtmlForWebview(this.panel.webview.cspSource, asset);
    this.panel.webview.onDidReceiveMessage((message: any) => this.receive(message));
    this.panel.onDidDispose(() => {
      this.panel = null;
      this.waiting = [];
    });
    return this.panel;
  }

  public isOpen(): boolean {
    return this.panel !== null;
  }

  /** Delivers a message, holding it until the page has loaded and can listen. */
  public postMessage(message: HostMessagePayload): void {
    if (!this.panel) {
      return;
    }
    if (this.isReady) {
      this.panel.webview.postMessage(message);
    } else {
      this.waiting.push(message);
    }
  }

  public onDidReceiveMessage(handler: (msg: WebviewMessagePayload) => void): void {
    this.messageHandlers.push(handler);
  }

  private receive(raw: any): void {
    const message = MessageProtocolRouter.parseWebviewMessage(raw);
    if (!message) {
      return;
    }
    if (message.command === 'READY') {
      this.isReady = true;
      this.waiting.splice(0).forEach((held) => this.postMessage(held));
    }
    this.messageHandlers.forEach((handler) => handler(message));
  }

  public getHtmlForWebview(cspSource: string, asset: (name: string) => string): string {
    const nonce = randomBytes(16).toString('hex');
    const policy = `default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}'`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${policy}">
  <title>TraceGraph</title>
  <link rel="stylesheet" href="${asset('main.css')}">
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${asset('main.js')}"></script>
</body>
</html>`;
  }

  public dispose(): void {
    this.panel?.dispose();
    this.panel = null;
    this.messageHandlers = [];
  }
}
