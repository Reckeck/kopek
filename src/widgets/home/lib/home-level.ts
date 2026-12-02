import type { HomeBlock } from './home-layout'

/** Which areas are on (spec app-levels): the advanced level and the modules «Бизнес» and «Имущество». */
export interface HomeAreas {
  advanced: boolean
  business: boolean
  property: boolean
}

/** The area each gated Home block needs; the other blocks show at every level (D2: only entries and empty blocks are gated). */
const BLOCK_AREA: Partial<Record<HomeBlock, keyof HomeAreas>> = {
  forecast: 'advanced',
  taxes: 'business',
}

/** The area each upcoming kind needs: utilities are the «Имущество» module's, an automation's run is the advanced level's. */
const UPCOMING_AREA: Partial<Record<UpcomingKind, keyof HomeAreas>> = {
  housing: 'property',
  rejected_run: 'advanced',
  unconfirmed_run: 'advanced',
}

const TODO_AREA: Partial<Record<TodayTodoKind, keyof HomeAreas>> = {
  utility_overdue: 'property',
}

/** A block a level or module can switch off; until the settings arrive it keeps its place as a skeleton (rule 17). */
export const blockGated = (block: HomeBlock): boolean => BLOCK_AREA[block] !== undefined

export const blockShown = (block: HomeBlock, areas: HomeAreas): boolean => {
  const area = BLOCK_AREA[block]
  return area === undefined || areas[area]
}

export const upcomingShown = (kind: UpcomingKind, areas: HomeAreas): boolean => {
  const area = UPCOMING_AREA[kind]
  return area === undefined || areas[area]
}

export const todoShown = (kind: TodayTodoKind, areas: HomeAreas): boolean => {
  const area = TODO_AREA[kind]
  return area === undefined || areas[area]
}
