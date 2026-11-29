import type { PickOption } from './category-pick'

/** What was typed in the picker's search: «Продукты:Вода» names a parent and a subcategory, «вода» only a name. */
export interface CategoryQuery {
  parent: string | null
  name: string
}

/** The separator of the typed path: «Продукты:Вода» = «Вода» inside «Продукты». */
const PATH_MARK = ':'

/** Splits the search at the first colon, both sides trimmed; no colon (or nothing before it) is a plain name. */
export function parseCategoryQuery(text: string): CategoryQuery {
  const at = text.indexOf(PATH_MARK)
  if (at < 0) return { parent: null, name: text.trim() }
  const parent = text.slice(0, at).trim()
  const name = text.slice(at + 1).trim()
  return parent ? { parent, name } : { parent: null, name }
}

/** A subcategory the search offers to create, under an existing parent or a new one typed before the colon. */
export interface ChildDraft<Option extends PickOption = PickOption> {
  /** The existing parent; `null` when it is created too. */
  parent: Option | null
  parentName: string
  name: string
}

/** What the search shows: the matching rows, the one that is exactly the typed path, and what it may create. */
export interface CategorySearch<Option extends PickOption = PickOption> {
  similar: Option[]
  exact: Option | null
  createChild: ChildDraft<Option> | null
  /** The name of a new top-level category, when none of that name exists. */
  createTop: string | null
}

const fold = (text: string) => text.trim().toLocaleLowerCase()
const nameOf = (option: PickOption) => option.name ?? option.label

/**
 * The picker's search (board 493818): a plain word matches by the whole line («Продукты › Вода») and offers a new
 * top-level category when no category has that name; «Продукты:Вода» finds the parent and its subcategory —
 * the existing one to pick, else «Создать «Вода» в «Продукты»» (the parent is created too when it is not there) —
 * and offers «Вода» as a top-level category when there is no top-level one of that name.
 */
export function searchCategories<Option extends PickOption>(
  options: readonly Option[],
  text: string,
): CategorySearch<Option> {
  const query = parseCategoryQuery(text)
  const name = fold(query.name)
  const named = (option: Option, wanted: string) => fold(nameOf(option)) === wanted
  if (query.parent === null) {
    const similar = name ? options.filter((option) => fold(option.label).includes(name)) : [...options]
    const exact = options.find((option) => named(option, name)) ?? null
    return { similar, exact, createChild: null, createTop: name && !exact ? query.name : null }
  }
  const parentText = fold(query.parent)
  const parent = options.find((option) => !option.parent && named(option, parentText)) ?? null
  const children = parent ? options.filter((option) => option.parent === parent.value) : []
  const exact = children.find((option) => named(option, name)) ?? null
  const near = (option: Option) => !name || fold(nameOf(option)).includes(name)
  const similar = unique([
    ...(parent ? [parent] : options.filter((option) => !option.parent && fold(nameOf(option)).includes(parentText))),
    ...children.filter(near),
    ...(name ? options.filter((option) => fold(nameOf(option)).includes(name)) : []),
  ])
  const createChild =
    name && !exact ? { parent, parentName: parent ? nameOf(parent) : query.parent, name: query.name } : null
  const topTaken = options.some((option) => !option.parent && named(option, name))
  return { similar, exact, createChild, createTop: name && !topTaken ? query.name : null }
}

function unique<Option extends PickOption>(list: Option[]): Option[] {
  const seen = new Set<string>()
  return list.filter((option) => !seen.has(option.value) && Boolean(seen.add(option.value)))
}
