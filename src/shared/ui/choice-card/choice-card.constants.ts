import type { InjectionKey } from 'vue'

/** Set by `ChoiceCards`: a `ChoiceCard` inside it is a radio item of that group, outside it is a plain button. */
export const CHOICE_GROUP_KEY: InjectionKey<true> = Symbol('choice-group')
