/**
 * Extension entry point: connects VS Code's editors and commands to the trace controller.
 */

import * as path from 'path';
import * as vscode from 'vscode';
import { checkOutExample, listExamples, locateResources } from './resources';
import { ProcessManager } from './runner/process_manager';
import { SessionManager } from './session/session_manager';
import { SourceFile, TraceController } from './trace_controller';
import { LineDecorator } from './views/decorator';
import { TraceGraphWebviewProvider } from './views/webview_provider';
import { DocumentWatcher } from './watcher/document_watcher';

const AUTO_RUN_DELAY_MS = 400;

export function activate(context: vscode.ExtensionContext) {
  const resources = locateResources(context.extensionPath);
  const storage = context.globalStorageUri.fsPath;
  const workspace = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

  const panel = new TraceGraphWebviewProvider(resources.webviewDir);
  const runner = new ProcessManager();
  const decorator = new LineDecorator();
  const watcher = new DocumentWatcher(() => controller.run({ automatic: true }), AUTO_RUN_DELAY_MS);

  // The panel takes focus when clicked, so the file being studied has to be remembered.
  let studied: vscode.TextDocument | undefined;
  const remember = (editor: vscode.TextEditor | undefined) => {
    if (editor?.document.languageId === 'python') studied = editor.document;
  };
  remember(vscode.window.activeTextEditor);

  const asSource = (document: vscode.TextDocument): SourceFile => ({
    path: document.fileName,
    text: document.getText(),
  });

  const controller = new TraceController({
    panel,
    runner,
    sessions: new SessionManager(path.join(workspace ? path.join(workspace, '.tracegraph') : storage, 'sessions')),
    autoRun: watcher,
    examples: () => listExamples(resources.examplesDir),
    now: Date.now,
    editor: {
      currentFile: () => (studied && !studied.isClosed ? asSource(studied) : null),
      reportError: (message) => void vscode.window.showErrorMessage(`TraceGraph: ${message}`),
      highlight: (file, line) => {
        for (const editor of vscode.window.visibleTextEditors) {
          if (editor.document.fileName !== file || line < 1 || line > editor.document.lineCount) {
            decorator.clear(editor);
            continue;
          }
          decorator.highlightLine(editor, line);
          editor.revealRange(
            editor.document.lineAt(line - 1).range,
            vscode.TextEditorRevealType.InCenterIfOutsideViewport
          );
        }
      },
      openExample: async (id) => {
        const file = await checkOutExample(resources.examplesDir, id, path.join(storage, 'examples'));
        const document = await vscode.workspace.openTextDocument(file);
        await vscode.window.showTextDocument(document, vscode.ViewColumn.One);
        studied = document;
        return asSource(document);
      },
    },
    runOptions: () => {
      const settings = vscode.workspace.getConfiguration('tracegraph');
      return {
        pythonPath:
          settings.get<string>('pythonPath') || (process.platform === 'win32' ? 'python' : 'python3'),
        timeoutSeconds: settings.get<number>('timeoutSeconds'),
        maxSteps: settings.get<number>('maxSteps'),
        engineRoot: resources.engineRoot,
      };
    },
  });

  const start = (action: () => void | Promise<void>) => async () => {
    await vscode.commands.executeCommand('setContext', 'tracegraph.active', true);
    await action();
  };
  const commands: Record<string, () => unknown> = {
    'tracegraph.open': start(() => controller.open()),
    'tracegraph.run': start(() => controller.run()),
    'tracegraph.stop': () => controller.stop(),
    'tracegraph.stepForward': () => controller.step('stepForward'),
    'tracegraph.stepBack': () => controller.step('stepBack'),
    'tracegraph.toggleAutoRun': () => controller.setAutoRun(!watcher.isAutoRunEnabled()),
  };

  context.subscriptions.push(
    ...Object.entries(commands).map(([name, run]) => vscode.commands.registerCommand(name, run)),
    vscode.window.onDidChangeActiveTextEditor(remember),
    vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (document === studied && contentChanges.length > 0) {
        watcher.onDocumentChanged(document.fileName, true);
      }
    }),
    watcher,
    decorator,
    panel,
    { dispose: () => runner.stop() }
  );
}

export function deactivate() {}
