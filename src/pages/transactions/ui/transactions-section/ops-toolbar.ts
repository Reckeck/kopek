import { ref } from 'vue'
import type { InjectionKey } from 'vue'

/** The id of the row next to the «List · Calendar» switch where the open page puts its controls. */
export const OPS_TOOLBAR_ID = 'ops-toolbar'

/** The column beside a computer's list where a result puts its «Выборка» (board 409535); an open card takes its place. */
export const OPS_ASIDE_ID = 'ops-aside'

/** The column beside a computer's calendar, from the switch's row down (board 375046): the chosen day and «Впереди». */
export const OPS_DAY_ASIDE_ID = 'ops-day-aside'

/** Set by the section: true when the toolbar row exists, so a page teleports into it. */
export const OPS_TOOLBAR: InjectionKey<boolean> = Symbol('ops-toolbar')

/**
 * Rows are picked or the list is a result: the pick's bar or the result's chips take the whole
 * toolbar row, the «List · Calendar» switch steps aside (boards 373452, 409535).
 */
export const opsSwitchHidden = ref(false)
