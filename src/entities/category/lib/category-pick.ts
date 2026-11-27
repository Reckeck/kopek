/** What the category picker needs of an option: its key, its line, and its parent when it is a subcategory. */
export interface PickOption {
  value: string
  label: string
  /** The parent's key when this is a subcategory. */
  parent?: string
  /** The category's own name without the parent («Вода»); `label` when absent. */
  name?: string
  /** The category group, when known (creating a category needs it). */
  group?: string
}

/** A top-level category of the picker with its subcategories right under it. */
export interface PickBranch<Option extends PickOption = PickOption> {
  option: Option
  children: Option[]
}

/** The picker's tree: top-level options in their order, each with its subcategories (a child of an absent parent stands alone). */
export function pickTree<Option extends PickOption>(options: readonly Option[]): PickBranch<Option>[] {
  const keys = new Set(options.map((option) => option.value))
  const branches = new Map<string, PickBranch<Option>>()
  for (const option of options) {
    if (!option.parent || !keys.has(option.parent)) branches.set(option.value, { option, children: [] })
  }
  for (const option of options) {
    if (option.parent && keys.has(option.parent)) branches.get(option.parent)?.children.push(option)
  }
  return [...branches.values()]
}

/** The outcome of a pick: the new selection, and whether the picker is done (closes). */
export interface PickResult {
  selection: string[]
  done: boolean
}

/**
 * A pick in the several-categories picker (owner 27.11): a top-level category replaces the selection and closes;
 * a subcategory toggles in the selection, the top-level ones drop out (a parent next to its own child folds into
 * the child, and a subcategory with an unrelated top-level one is not what was meant), and the picker stays open.
 */
export function pickCategory(
  selection: readonly string[],
  option: PickOption,
  options: readonly PickOption[],
): PickResult {
  if (!option.parent) return { selection: [option.value], done: true }
  if (selection.includes(option.value))
    return { selection: selection.filter((key) => key !== option.value), done: false }
  const subcategories = new Set(options.filter((entry) => entry.parent).map((entry) => entry.value))
  return { selection: [...selection.filter((key) => subcategories.has(key)), option.value], done: false }
}

/** The order the selection reads in: the picker's order, so «Продукты › Вода, Хлеб» does not depend on the clicks. */
export function orderedSelection(selection: readonly string[], options: readonly PickOption[]): string[] {
  const index = new Map(options.map((option, position) => [option.value, position]))
  const rank = (key: string) => index.get(key) ?? Number.MAX_SAFE_INTEGER
  return [...selection].sort((left, right) => rank(left) - rank(right))
}

/** Keeps only the keys the options offer (a category of the other kind does not carry over). */
export function offeredSelection(selection: readonly string[], options: readonly PickOption[]): string[] {
  const keys = new Set(options.map((option) => option.value))
  return selection.filter((key) => keys.has(key))
}
