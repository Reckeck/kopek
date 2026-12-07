/** The terms of a rent item (`housing`), `null` for any other kind. */
export function rentTermsOf(item: UtilityItem) {
  return 'housing' in item.kind ? item.kind.housing : null
}

/** The new room's contract runs to the old one's end (owner, 07.12): the same company, the same term; none if it ended. */
export const carriedContractTo = (previous: string | null | undefined, moveDate: string) =>
  previous && previous >= moveDate ? previous : ''
