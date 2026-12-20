/**
 * Formats recorded values for display.
 */

const OBJECT_REFERENCE = /^<(\w+) object at 0x[0-9a-f]+>$/;
const NOT_DATA = /^<(function|type|module|builtin_function_or_method|method|_\w+)\b/;
const MAX_LENGTH = 28;

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function formatValue(value: any): string {
  if (value === null || value === undefined) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (Array.isArray(value)) return shorten(`[${value.map(formatValue).join(', ')}]`);
  if (typeof value === 'object') {
    return shorten(`{${Object.entries(value).map(([k, v]) => `${k}: ${formatValue(v)}`).join(', ')}}`);
  }
  const reference = typeof value === 'string' && OBJECT_REFERENCE.exec(value);
  return reference ? reference[1] : shorten(String(value));
}

function shorten(text: string): string {
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;
}

/** Excludes functions, imports and typing helpers, which are scaffolding rather than data. */
export function isData(value: any): boolean {
  return !(typeof value === 'string' && NOT_DATA.test(value));
}

/** True for values that are best read as a single number or word. */
export function isScalar(value: any): boolean {
  return (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && isData(value) && !OBJECT_REFERENCE.test(value))
  );
}
