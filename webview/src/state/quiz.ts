/**
 * Turns steps whose outcome can be worked out from the screen into questions.
 */

import { FrameState } from '../types';

export interface Question {
  prompt: string;
  options: string[];
  answer: string;
}

const OPTION_COUNT = 4;
const WHOLE_NUMBER = /^-?\d+$/;

function numericOptions(answer: string, nearby: string[]): string[] {
  const value = Number(answer);
  const candidates = [...nearby.map(Number), value + 1, value - 1, value + 2, value + 3];
  const options = new Set<number>([value]);
  for (const candidate of candidates) {
    if (options.size === OPTION_COUNT) break;
    if (value >= 0 && candidate < 0) continue;
    options.add(candidate);
  }
  return [...options].sort((a, b) => a - b).map(String);
}

export function questionFor(frame: FrameState | null): Question | null {
  const insight = frame?.insight;
  if (!insight) return null;

  if (insight.kind === 'condition' && typeof insight.outcome === 'boolean') {
    return {
      prompt: `Is \`${insight.source.replace(/^(if|while) /, '')}\` true right now?`,
      options: ['Yes', 'No'],
      answer: insight.outcome ? 'Yes' : 'No',
    };
  }

  const result = insight.result;
  if (!result || !WHOLE_NUMBER.test(result)) return null;

  if (insight.kind === 'return' && insight.label) {
    return {
      prompt: `What does \`${insight.label}\` return?`,
      options: numericOptions(result, []),
      answer: result,
    };
  }

  const needsWork = insight.substituted != null && insight.substituted !== result;
  if (insight.kind === 'assign' && needsWork) {
    const target = insight.source.split(/\s(?:[-+*/%&|]|\/\/)?=\s/)[0];
    const operands = insight.substituted!.match(/-?\b\d+\b/g) ?? [];
    return {
      prompt: `What will \`${target}\` be after this line?`,
      options: numericOptions(result, operands),
      answer: result,
    };
  }
  return null;
}
