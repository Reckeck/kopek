import type { CategoryNode } from '@/entities/category'

/** The categories left by the search, and the parents whose subcategories matched (the table opens those). */
export interface CategoryFilter {
  nodes: CategoryNode[]
  open: string[]
}

/**
 * The categories table's search (Q46): a top-level category stays when its own name matches (with every subcategory) or
 * when some subcategory's name does (then with only the matching ones, and the parent is listed in `open`).
 * An empty text keeps everything.
 */
export function filterForest(
  forest: readonly CategoryNode[],
  text: string,
  labelOf: (category: Category) => string,
): CategoryFilter {
  const wanted = text.trim().toLocaleLowerCase()
  if (!wanted) return { nodes: [...forest], open: [] }
  const hit = (node: CategoryNode) => labelOf(node.category).toLocaleLowerCase().includes(wanted)
  const nodes: CategoryNode[] = []
  const open: string[] = []
  for (const node of forest) {
    const children = node.children.filter(hit)
    if (hit(node)) nodes.push(node)
    else if (children.length) nodes.push({ ...node, children })
    else continue
    if (children.length) open.push(node.category.key)
  }
  return { nodes, open }
}

/** The top-level categories that are in the archive (their subcategories go with them). */
export const archivedRoots = (forest: readonly CategoryNode[]): CategoryNode[] =>
  forest.filter((node) => node.category.archived)

/** The forest without its archived top-level categories. */
export const liveRoots = (forest: readonly CategoryNode[]): CategoryNode[] =>
  forest.filter((node) => !node.category.archived)
