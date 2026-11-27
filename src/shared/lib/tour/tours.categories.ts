import type { TourStep } from './tours.types.ts'

/** «Категории» (boards 528789, 994844): the categories, and a picked category's rules in its panel. */
export const CATEGORIES_TOURS: Record<string, TourStep[]> = {
  'money-categories': [
    { target: 'categories-search', key: 'categoriesTour.search', side: 'bottom' },
    { target: 'categories-spend', key: 'categoriesTour.spend', side: 'right' },
    { target: 'categories-rules', key: 'categoriesTour.rules', side: 'left' },
  ],
}
