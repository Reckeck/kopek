/** The terms of a rent item (`housing`), `null` for any other kind. */
export function rentTermsOf(item: UtilityItem) {
  return 'housing' in item.kind ? item.kind.housing : null
}
