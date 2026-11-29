/** The latest time any paired device synced, or null when none ever did. */
export function latestSync(peers: readonly Pick<SyncPeerView, 'last_synced_at'>[]): string | null {
  return peers.reduce<string | null>((best, peer) => {
    const at = peer.last_synced_at
    return at && (!best || at > best) ? at : best
  }, null)
}

/** The journal lines by their calendar day, newest day first (board 417940: «Сегодня», «Вчера»). */
export function byDay<Row extends { at: string }>(rows: readonly Row[]): { day: string; rows: Row[] }[] {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const at = new Date(row.at)
    const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
    const list = groups.get(day) ?? []
    list.push(row)
    groups.set(day, list)
  }
  return [...groups.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([day, list]) => ({ day, rows: list }))
}
