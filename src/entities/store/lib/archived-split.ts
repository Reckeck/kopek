/**
 * Q132: a parent's sub-accounts read live first and archived apart («Архив · N»), the way categories and cash
 * currencies do. Archived ones keep their place in the data (the core returns them), only the reading moves them.
 */
export function splitArchived<Row extends { store: Pick<Store, 'archived'> }>(
  rows: readonly Row[],
): { live: Row[]; archived: Row[] } {
  return {
    live: rows.filter((row) => !row.store.archived),
    archived: rows.filter((row) => row.store.archived),
  }
}
