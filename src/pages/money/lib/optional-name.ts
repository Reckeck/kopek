/**
 * A row's name in «Необязательные». The key `category:` (empty id) is spending without a category, whose name
 * the flow leaves empty; a category that cannot be resolved falls back to the row's own name.
 */
export function optionalName(
  id: string | null,
  rowName: string,
  resolve: (id: string, fallback: string) => string,
  none: string,
): string {
  const resolved = id ? resolve(id, rowName) : rowName
  return resolved || rowName || none
}
