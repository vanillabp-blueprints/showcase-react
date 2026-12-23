import { EXPORT_NAMES } from '@acme/bc-module-kit';

/**
 * The name of the function the file of a data entry exports. It comes from EXPORT_NAMES of the
 * types library only, so the host and bc-check-entries always agree. undefined: no data entry.
 */
export function exportNameOf(entry: string): string | undefined {
  return (EXPORT_NAMES as Readonly<Record<string, string>>)[entry];
}
