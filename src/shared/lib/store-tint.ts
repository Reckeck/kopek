import { shallowRef } from 'vue'

/**
 * An account's identity colour (Q96): `Store.color` tints its icon wherever the account shows — a soft wash of the
 * colour behind the glyph, the glyph in the colour itself (`store-badge` in `styles.css`, mixed with the theme
 * surface so it reads in light and dark). A sub-account without a colour of its own takes its parent's.
 */

/** A stored colour as the palette writes it: trimmed, lower-case; anything but a 3- or 6-digit hex is «none». */
export function normalizeColor(color: string | null | undefined): string {
  const value = (color ?? '').trim().toLowerCase()
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(value) ? value : ''
}

/** Each account's resolved colour (its own or the nearest ancestor's), filled from every `get_store_tree` answer. */
const resolved = shallowRef<ReadonlyMap<string, string>>(new Map())

/** The colours of a whole tree, a sub-account inheriting its parent's when it has none. */
export function treeColors(tree: StoreTreeNode[], inherited = ''): Map<string, string> {
  const colors = new Map<string, string>()
  for (const node of tree) {
    const color = normalizeColor(node.store.color) || inherited
    if (color) colors.set(node.store.id, color)
    for (const [id, child] of treeColors(node.children, color)) colors.set(id, child)
  }
  return colors
}

/** Remembers the colours of a fresh store tree, so a row that holds only a `Store` still finds an inherited one. */
export function registerStoreTreeColors(tree: StoreTreeNode[]): void {
  resolved.value = treeColors(tree)
}

/** The colour an account shows: its own, else its parent's (as the last tree had it); `''` is «none». */
export function storeColor(store: Pick<Store, 'id' | 'color' | 'parent_id'> | null | undefined): string {
  if (!store) return ''
  const own = normalizeColor(store.color)
  if (own) return own
  return resolved.value.get(store.id) ?? (store.parent_id ? (resolved.value.get(store.parent_id) ?? '') : '')
}

/** The colour of an account known only by its id (a parent drawn as a heading), as the last tree had it. */
export function storeColorById(id: string | null | undefined): string {
  return id ? (resolved.value.get(id) ?? '') : ''
}

/** The CSS variables of a tint: `--store-color` for a colour, nothing (the neutral look) without one. */
export function tintStyle(color: string | null | undefined): Record<string, string> | undefined {
  const value = normalizeColor(color)
  return value ? { '--store-color': value } : undefined
}
