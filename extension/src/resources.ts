/**
 * Locates the engine, webview bundle and examples that ship alongside the extension.
 */

import * as fs from 'fs';
import * as path from 'path';

export interface Resources {
  /** Directory containing the `tracegraph_engine` package. */
  engineRoot: string;
  webviewDir: string;
  examplesDir: string;
}

export interface Example {
  id: string;
  title: string;
  summary: string;
}

/** Packaged extensions carry a `bundled` copy; a source checkout uses its sibling folders. */
export function locateResources(extensionPath: string): Resources {
  const bundled = path.join(extensionPath, 'bundled');
  if (fs.existsSync(bundled)) {
    return {
      engineRoot: bundled,
      webviewDir: path.join(bundled, 'webview'),
      examplesDir: path.join(bundled, 'examples'),
    };
  }
  const repository = path.dirname(extensionPath);
  return {
    engineRoot: repository,
    webviewDir: path.join(repository, 'webview', 'dist', 'bundle'),
    examplesDir: path.join(repository, 'examples'),
  };
}

const DOCSTRING = /^"""([^:"\n]+)(?:: ([^"\n]+))?"""/;

/** Reads each example's title and summary from its one-line docstring. */
export async function listExamples(examplesDir: string): Promise<Example[]> {
  const files = (await fs.promises.readdir(examplesDir)).filter((f) => f.endsWith('.py')).sort();
  return Promise.all(
    files.map(async (file) => {
      const source = await fs.promises.readFile(path.join(examplesDir, file), 'utf-8');
      const id = path.basename(file, '.py');
      const [, title = id, summary = ''] = DOCSTRING.exec(source) ?? [];
      return { id, title, summary: summary.charAt(0).toUpperCase() + summary.slice(1) };
    })
  );
}

/** Copies an example somewhere the learner can edit it, keeping any earlier edits. */
export async function checkOutExample(examplesDir: string, id: string, into: string): Promise<string> {
  const known = await listExamples(examplesDir);
  if (!known.some((example) => example.id === id)) {
    throw new Error(`Unknown example: ${id}`);
  }
  await fs.promises.mkdir(into, { recursive: true });
  const target = path.join(into, `${id}.py`);
  if (!fs.existsSync(target)) {
    await fs.promises.copyFile(path.join(examplesDir, `${id}.py`), target);
  }
  return target;
}
