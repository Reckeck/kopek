import type { InjectionKey } from 'vue'

/** The id of the row next to the «List · Calendar» switch where the open page puts its controls. */
export const OPS_TOOLBAR_ID = 'ops-toolbar'

/** Set by the section: true when the toolbar row exists, so a page teleports into it. */
export const OPS_TOOLBAR: InjectionKey<boolean> = Symbol('ops-toolbar')
