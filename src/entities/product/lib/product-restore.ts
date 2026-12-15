/** The reverse of an edit: the fields it changed, as they were; an empty text clears a field that was not set. */
export function restoreInput(before: Product, change: Omit<UpdateProductInput, 'id'>): UpdateProductInput {
  return {
    id: before.id,
    ...(change.name === undefined ? {} : { name: before.name }),
    ...(change.unit === undefined ? {} : { unit: before.unit ?? '' }),
    ...(change.category_id === undefined ? {} : { category_id: before.category_id ?? '' }),
    ...(change.archived === undefined ? {} : { archived: before.archived }),
  }
}
