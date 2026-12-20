/**
 * Debounced document change listener for live code execution triggering.
 */

export class DocumentWatcher {
  private timer: NodeJS.Timeout | null = null;
  private debounceDelayMs: number;
  private autoRunEnabled: boolean;
  private triggerCallback: (filePath: string) => void;

  constructor(
    triggerCallback: (filePath: string) => void,
    debounceDelayMs: number = 250,
    autoRunEnabled: boolean = false
  ) {
    this.triggerCallback = triggerCallback;
    this.debounceDelayMs = debounceDelayMs;
    this.autoRunEnabled = autoRunEnabled;
  }

  /**
   * Handles document change event. Debounces edits during active typing.
   */
  public onDocumentChanged(filePath: string, isPythonFile: boolean): void {
    if (!this.autoRunEnabled || !isPythonFile) {
      return;
    }

    if (this.timer) {
      clearTimeout(this.timer);
    }

    this.timer = setTimeout(() => {
      this.timer = null;
      this.triggerCallback(filePath);
    }, this.debounceDelayMs);
  }

  public setAutoRun(enabled: boolean): void {
    this.autoRunEnabled = enabled;
  }

  public isAutoRunEnabled(): boolean {
    return this.autoRunEnabled;
  }

  public dispose(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
