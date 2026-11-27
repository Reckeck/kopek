import type { TourStep } from './tours.types.ts'

/** «Категории и правила» (boards 528789, 994844): the switch, the spending categories, the rules. */
export const CATEGORIES_TOURS: Record<string, TourStep[]> = {
  'money-categories': [
    { target: 'categories-tabs', key: 'categoriesTour.tabs', side: 'bottom' },
    { target: 'categories-spend', key: 'categoriesTour.spend', side: 'right' },
    { target: 'categories-rules-preview', key: 'categoriesTour.rules', side: 'left' },
    { target: 'categories-rules', key: 'categoriesTour.rules', side: 'bottom' },
  ],
}
