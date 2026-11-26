import { ref } from 'vue'

/**
 * The phone's bottom bar can give its place to a page's own bar (board 372546: «Панель действий
 * занимает место нижней навигации»). The page teleports its bar into the slot and sets `taken`
 * while it is there; the shell then hides the navigation.
 */
export const BOTTOM_SLOT_ID = 'app-bottom-slot'
export const bottomSlotTaken = ref(false)
