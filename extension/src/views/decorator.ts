/**
 * Editor line decoration provider highlighting active executing line in VS Code.
 */

export interface RangeInfo {
  startLine: number;
  startChar: number;
  endLine: number;
  endChar: number;
}

export function computeLineRange(lineNumber: number, lineLength: number = 100): RangeInfo {
  // Convert 1-based line number to 0-based VS Code line index
  const zeroBasedLine = Math.max(0, lineNumber - 1);
  return {
    startLine: zeroBasedLine,
    startChar: 0,
    endLine: zeroBasedLine,
    endChar: Math.max(1, lineLength),
  };
}

export class LineDecorator {
  private decorationType: any = null;

  constructor() {
    try {
      // Dynamic require to prevent MODULE_NOT_FOUND when running unit tests outside VS Code
      const vscode = require('vscode');
      if (vscode && vscode.window && vscode.window.createTextEditorDecorationType) {
        this.decorationType = vscode.window.createTextEditorDecorationType({
          backgroundColor: 'rgba(64, 158, 255, 0.25)',
          isWholeLine: true,
          overviewRulerColor: 'rgba(64, 158, 255, 0.8)',
          overviewRulerLane: vscode.OverviewRulerLane ? vscode.OverviewRulerLane.Left : 1,
        });
      }
    } catch {
      // Running outside VS Code Extension Host
    }
  }

  /**
   * Highlights specified line in active editor.
   */
  public highlightLine(editor: any, lineNumber: number): void {
    if (!this.decorationType || !editor) {
      return;
    }

    try {
      const vscode = require('vscode');
      const rangeInfo = computeLineRange(lineNumber, editor.document.lineAt(Math.max(0, lineNumber - 1)).text.length);
      const range = new vscode.Range(
        new vscode.Position(rangeInfo.startLine, rangeInfo.startChar),
        new vscode.Position(rangeInfo.endLine, rangeInfo.endChar)
      );

      editor.setDecorations(this.decorationType, [range]);
    } catch {
      // Ignore if editor decoration APIs unavailable
    }
  }

  /**
   * Clears highlights from active editor.
   */
  public clear(editor: any): void {
    if (this.decorationType && editor) {
      try {
        editor.setDecorations(this.decorationType, []);
      } catch {
        // Ignore
      }
    }
  }

  public dispose(): void {
    if (this.decorationType) {
      try {
        this.decorationType.dispose();
      } catch {
        // Ignore
      }
      this.decorationType = null;
    }
  }
}
