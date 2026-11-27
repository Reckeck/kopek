import type { Component } from 'vue'

import type { PickOption } from '../../lib/category-pick'

/** A category as the picker lists it; a subcategory names its `parent` and reads «Продукты › Вода» in `label`. */
export type CategoryChoice = PickOption

/** A choice with its icon looked up once. */
export interface IconChoice extends CategoryChoice {
  icon: Component
}
