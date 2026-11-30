/** Commands: categories with one level of subcategories (spec «Subcategories»), as the core decides them. */

import { txMeta } from '@/shared/lib/transactions'
import { resolve } from './core'
import type { MockCommands } from './core'
import { mockTransactions } from './demo'
import { mockCategories, mockRules } from './ledger'
import { checkCategoryLook } from './category-look'

const treeError = (code: string, message: string) => ({ code, message })

const find = (key: string) => mockCategories.find((entry) => entry.key === key)
const childrenOf = (key: string) => mockCategories.filter((entry) => entry.parent === key && entry.key !== key)
const usedByOperations = (key: string) => mockTransactions.some((tx) => txMeta(tx).categories.includes(key))

/** The core's `check_parent`: a live top-level user category of the same group. */
function checkParent(key: string | null, parentKey: string, group: CategoryGroup) {
  if (key === parentKey) throw treeError('CATEGORY_CYCLE', 'a category cannot be its own parent')
  const parent = find(parentKey)
  if (!parent) throw treeError('MISSING', `category ${parentKey}`)
  if (parent.group === 'service') throw treeError('INVALID_INPUT', 'system categories cannot be changed')
  if (parent.parent || (key && childrenOf(key).length > 0))
    throw treeError('CATEGORY_TOO_DEEP', 'a subcategory cannot have subcategories of its own')
  if (parent.archived) throw treeError('CATEGORY_PARENT_ARCHIVED', 'restore the parent category first')
  if (parent.group !== group)
    throw treeError('CATEGORY_GROUP_MISMATCH', 'a subcategory must be in the same group as its parent')
}

/** The spending kinds are one side, income the other: where a deleted category's uses may go. */
const sideOf = (group: CategoryGroup) => (group === 'income' ? 'income' : 'spend')

/** The core's `check_target`: another live, editable category on the same side. */
function checkTarget(category: Category, targetKey: string) {
  if (targetKey === category.key) throw treeError('CATEGORY_CYCLE', 'a category cannot be its own target')
  const target = find(targetKey)
  if (!target) throw treeError('MISSING', `category ${targetKey}`)
  if (target.group === 'service') throw treeError('INVALID_INPUT', 'system categories cannot be changed')
  if (target.archived) throw treeError('INVALID_INPUT', `category ${targetKey} is archived`)
  if (sideOf(target.group) !== sideOf(category.group))
    throw treeError('CATEGORY_GROUP_MISMATCH', 'the target is on the other side (spending / income)')
}

/** What the removal remembers about the uses it re-keys (the mock has no limits or utility lines). */
function emptyRemoval(categories: Category[], lifted: Category[]): CategoryRemoval {
  return { categories, lifted, transactions: [], rules: [], budgets: [], utility_items: [] }
}

/** Every use of `from` becomes `to`: operations (each key once, a parent folded into its own child), rules. */
function rekey(from: string, to: string, removal: CategoryRemoval) {
  for (const tx of mockTransactions) {
    const meta = txMeta(tx)
    if (!meta.categories.includes(from)) continue
    removal.transactions.push({ id: meta.id, categories: [...meta.categories] })
    const renamed = [...new Set(meta.categories.map((key) => (key === from ? to : key)))]
    meta.categories = renamed.filter((key) => !renamed.some((other) => find(other)?.parent === key))
  }
  for (const rule of mockRules) {
    if (rule.category !== from) continue
    removal.rules.push({ ...rule })
    rule.category = to
  }
}

const isUsed = (key: string) => usedByOperations(key) || mockRules.some((rule) => rule.category === key)

function remove(key: string, removal: CategoryRemoval) {
  const index = mockCategories.findIndex((entry) => entry.key === key)
  if (index < 0) return
  removal.categories.push(...mockCategories.splice(index, 1))
}

function deleteParent(
  category: Category,
  children: ChildrenOnDelete | undefined,
  reassignTo: string | undefined,
): CategoryRemoval {
  const kids = childrenOf(category.key)
  if (!children) throw treeError('CATEGORY_HAS_CHILDREN', 'the category has subcategories')
  const removal = emptyRemoval([], [])
  if (children === 'merge') {
    for (const kid of kids) {
      rekey(kid.key, category.key, removal)
      remove(kid.key, removal)
    }
    return removal
  }
  if (isUsed(category.key)) {
    if (!reassignTo) throw treeError('CATEGORY_REASSIGN_REQUIRED', "the category's own operations need a target")
    checkTarget(category, reassignTo)
    rekey(category.key, reassignTo, removal)
  }
  for (const kid of kids) {
    removal.lifted.push({ ...kid })
    kid.parent = undefined
  }
  remove(category.key, removal)
  return removal
}

/** A category without subcategories: unused goes; a used one needs a target for its operations and rules. */
function deleteLeaf(category: Category, reassignTo: string | undefined): CategoryRemoval {
  const removal = emptyRemoval([], [])
  if (isUsed(category.key)) {
    if (!reassignTo) throw treeError('CATEGORY_REASSIGN_REQUIRED', "the category's own operations need a target")
    checkTarget(category, reassignTo)
    rekey(category.key, reassignTo, removal)
  }
  remove(category.key, removal)
  return removal
}

/** The undo: the removed categories, the lifted ones as they were, every re-keyed use as it was. */
function restore(removal: CategoryRemoval) {
  for (const category of removal.categories)
    if (find(category.key)) throw treeError('ALREADY_EXISTS', `category ${category.key}`)
  mockCategories.push(...removal.categories)
  for (const lifted of removal.lifted) {
    const live = find(lifted.key)
    if (live) live.parent = lifted.parent
  }
  for (const before of removal.transactions) {
    const tx = mockTransactions.find((entry) => txMeta(entry).id === before.id)
    if (tx) txMeta(tx).categories = [...before.categories]
  }
  for (const before of removal.rules) {
    const rule = mockRules.find((entry) => entry.id === before.id)
    if (rule) Object.assign(rule, before)
    else mockRules.push({ ...before })
  }
}

export const categoryCommands: MockCommands = {
  list_categories: (_call) => {
    return resolve(mockCategories)
  },
  create_category: ({ body }) => {
    const input = body as CreateCategoryInput
    if (input.parent) checkParent(null, input.parent, input.group)
    const key =
      (input.key || input.name)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_') || `cat_${Date.now()}`
    const category: Category = {
      key: find(key) ? `${key}_${Date.now()}` : key,
      name: input.name.trim(),
      group: input.group,
      archived: false,
      essential: null,
      passive: null,
      parent: input.parent || undefined,
      period_rule: input.period_rule ?? undefined,
    }
    mockCategories.push(category)
    return resolve(category)
  },
  update_category: ({ body }) => {
    const input = body as UpdateCategoryInput
    const category = find(input.key)
    if (!category) throw treeError('MISSING', 'category')
    const parent = category.parent ? find(category.parent) : undefined
    if (parent && parent.group !== input.group)
      throw treeError('CATEGORY_GROUP_MISMATCH', 'a subcategory must be in the same group as its parent')
    Object.assign(category, { name: input.name?.trim() || null, group: input.group })
    for (const child of childrenOf(category.key)) child.group = input.group
    if (input.essential !== null && input.essential !== undefined) category.essential = input.essential
    if (input.passive !== null && input.passive !== undefined) category.passive = input.passive
    // The core keeps the stored rule when none is given, and refuses a rule with `clear_period_rule`.
    if (input.period_rule && input.clear_period_rule)
      throw treeError('INVALID_INPUT', 'period_rule and clear_period_rule together')
    if (input.period_rule) category.period_rule = input.period_rule
    if (input.clear_period_rule) delete category.period_rule
    return resolve(category)
  },
  set_category_look: ({ body }) => {
    const input = body as SetCategoryLookInput
    const category = find(input.key)
    if (!category) throw treeError('MISSING', `category ${input.key}`)
    if (category.group === 'service') throw treeError('INVALID_INPUT', 'system categories cannot be changed')
    checkCategoryLook(input.icon, input.color)
    category.icon = input.icon ?? undefined
    category.color = input.color ?? undefined
    return resolve(category)
  },
  archive_category: ({ args }) => {
    const category = find(String(args?.key))
    if (!category) return resolve({})
    const archived = Boolean(args?.archived)
    if (!archived && category.parent && find(category.parent)?.archived)
      throw treeError('CATEGORY_PARENT_ARCHIVED', 'restore the parent category first')
    category.archived = archived
    for (const child of childrenOf(category.key)) child.archived = archived
    return resolve({})
  },
  move_category: ({ body }) => {
    const input = body as MoveCategoryInput
    const category = find(input.key)
    if (!category) throw treeError('MISSING', `category ${input.key}`)
    if (input.parent) checkParent(category.key, input.parent, category.group)
    category.parent = input.parent || undefined
    return resolve(category)
  },
  delete_category: ({ args }) => {
    const category = find(String(args?.key))
    if (!category) throw treeError('MISSING', `category ${String(args?.key)}`)
    if (category.group === 'service') throw treeError('INVALID_INPUT', 'system categories cannot be changed')
    const reassignTo = (args?.reassignTo as string | undefined) || undefined
    if (childrenOf(category.key).length > 0)
      return resolve(deleteParent(category, args?.children as ChildrenOnDelete | undefined, reassignTo))
    return resolve(deleteLeaf(category, reassignTo))
  },
  restore_category: ({ args }) => {
    restore(args?.removal as CategoryRemoval)
    return resolve({})
  },
  list_categorization_rules: (_call) => {
    return resolve([...mockRules].sort((left, right) => left.order - right.order))
  },
  create_categorization_rule: ({ body }) => {
    const input = body as CreateRuleInput
    const rule = {
      id: crypto.randomUUID(),
      pattern: input.pattern,
      category: input.category,
      active: true,
      order: mockRules.length,
    }
    mockRules.push(rule)
    return resolve(rule)
  },
  update_categorization_rule: ({ body }) => {
    const input = body as UpdateRuleInput
    const rule = mockRules.find((entry) => entry.id === input.id)
    if (rule) Object.assign(rule, { pattern: input.pattern, category: input.category, active: input.active })
    return resolve(rule)
  },
  delete_categorization_rule: ({ args }) => {
    mockRules.splice(
      mockRules.findIndex((entry) => entry.id === String(args?.id)),
      1,
    )
    return resolve({})
  },
  reorder_categorization_rules: ({ args }) => {
    const ids = (args?.ids as string[]) ?? []
    for (const rule of mockRules) rule.order = ids.indexOf(rule.id) >= 0 ? ids.indexOf(rule.id) : ids.length
    return resolve({})
  },
}
