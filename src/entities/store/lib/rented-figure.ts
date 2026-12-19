import { isRentedProperty } from './property-draft'

/**
 * What stands where an account's balance figure is (owner Q100b, 29.11: «Пиши»): a rented home is not an asset, so
 * its header, its Capital row and its picker line read «Аренда» instead of «0 ₽»; any other account shows its money.
 */
export function rentedFigureLabel(store: Pick<Store, 'property'> | null | undefined, t: (key: string) => string) {
  return isRentedProperty(store?.property) ? t('propertyRent.toggle') : null
}

export function isRentedHome(store: Pick<Store, 'property'> | null | undefined): boolean {
  return isRentedProperty(store?.property)
}
