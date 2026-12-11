/** The delete dialog's list: what still holds an account (`get_store_links`), grouped by kind. */

export interface StoreLinkGroup {
  kind: StoreLink['kind']
  rows: StoreLink[]
}

/** The backend sorts by kind, so a group is a run of one kind; the order is kept. */
export function groupStoreLinks(links: readonly StoreLink[]): StoreLinkGroup[] {
  const groups: StoreLinkGroup[] = []
  for (const link of links) {
    const group = groups.find((entry) => entry.kind === link.kind)
    if (group) group.rows.push(link)
    else groups.push({ kind: link.kind, rows: [link] })
  }
  return groups
}
