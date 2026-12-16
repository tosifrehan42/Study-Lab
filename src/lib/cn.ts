export type ClassValue = string | false | null | undefined;

/**
 * Joins truthy CSS class names into a single space-delimited string.
 */
export function cn(...values: ReadonlyArray<ClassValue>): string {
  return values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).join(' ');
}
