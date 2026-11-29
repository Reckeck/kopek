<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { TooltipRoot } from 'reka-ui'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { settingsQuery } from '@/shared/lib/settings-link'
import { Button } from '@/shared/ui/button'
import { TooltipContent } from '@/shared/ui/tooltip'

import { sumOf, sumOfFocus } from '../../lib/money-target'
import { MoneyCard } from '../money-card'

/**
 * The one conversions tooltip for every `<Money>` on screen: a page has
 * hundreds of sums, and a tooltip each was slow to appear and swapped the
 * sum's element on first hover. This host watches the pointer, waits like any
 * tooltip, and shows the conversions next to the sum it rests on — any sum,
 * in text or in a button; a click still opens the card (`MoneyCardHost`).
 * From the keyboard the focus on a button with a sum shows it. A finger has
 * no hover: it taps for the card, or holds a sum in a button.
 *
 * Owner, 29.11: what a hover shows is the sum card itself (the base currency, the rate, the favourites,
 * «Все курсы»), not a short line — a sum inside a link (a «Капитал» row) opens its page on a click, so the
 * hover is the way to its currencies there. The pointer may move into the card to press «Все курсы».
 */
/** Owner, 29.11: the card waits 600 ms, so a pointer passing over sums does not flash it. */
const OPEN_DELAY_MS = 600
/** The pointer crossing the gap between the sum and the card does not close it. */
const LEAVE_GRACE_MS = 300
/** Right after a scroll the sums slide under a still pointer: no tooltip then. */
const SCROLL_QUIET_MS = 200

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const open = ref(false)
const card = ref<HTMLElement | null>(null)
const target = ref<HTMLElement | null>(null)
const amount = ref(0)
const currency = ref('')
const at = ref('')
let showTimer: ReturnType<typeof setTimeout> | undefined
let hideTimer: ReturnType<typeof setTimeout> | undefined
let scrolledAt = 0
/** The sum a pending timer will show: moving over it again does not restart the wait. */
let pending: HTMLElement | null = null

function show(sum: HTMLElement) {
  // The card of this very sum is open: it says the same and more.
  if (sum.hasAttribute('data-money-open')) return
  target.value = sum
  amount.value = Number(sum.dataset.moneyAmount)
  currency.value = sum.dataset.moneyCurrency ?? ''
  at.value = sum.dataset.moneyAt ?? ''
  open.value = true
}

function hide() {
  pending = null
  clearTimeout(showTimer)
  clearTimeout(hideTimer)
  open.value = false
}

function schedule(sum: HTMLElement) {
  clearTimeout(hideTimer)
  if (open.value && sum === target.value) return
  if (pending === sum) return
  clearTimeout(showTimer)
  pending = sum
  // From one sum to the next the card follows at once, as tooltips do.
  showTimer = setTimeout(
    () => {
      pending = null
      show(sum)
    },
    open.value ? 0 : OPEN_DELAY_MS,
  )
}

const inCard = (node: EventTarget | null) => node instanceof Node && Boolean(card.value?.contains(node))

function leaveSoon() {
  clearTimeout(showTimer)
  pending = null
  if (!open.value) return
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    open.value = false
  }, LEAVE_GRACE_MS)
}

/**
 * The sum under the pointer. A row drawn as a stretched link (an operation row) lays its link over the
 * row's text, sums included, with `pointer-events: none` on the text: the pointer is on the link, so the
 * sum is found by the point (owner, 29.11: «в операциях не всплывает валюта»); a click stays the row's.
 */
function sumUnder(event: PointerEvent): HTMLElement | null {
  const own = sumOf(event.target)
  if (own || !(event.target instanceof Element) || !event.target.closest('a, button, [data-tx-row]')) return own
  return sumOf(document.elementsFromPoint(event.clientX, event.clientY).find((node) => sumOf(node)) ?? null)
}

useEventListener(document, 'pointermove', (event: PointerEvent) => {
  // A finger has no hover: the card would only flash on a tap.
  if (event.pointerType === 'touch') return
  if (inCard(event.target)) {
    clearTimeout(hideTimer)
    return
  }
  const sum = Date.now() - scrolledAt < SCROLL_QUIET_MS ? null : sumUnder(event)
  if (sum) schedule(sum)
  else if (open.value || pending) leaveSoon()
})
useEventListener(document.documentElement, 'pointerleave', leaveSoon)

// A press outside the card, a scroll, Esc: the card is in the way.
useEventListener(
  document,
  'pointerdown',
  (event: PointerEvent) => {
    if (!inCard(event.target)) hide()
  },
  { capture: true },
)
useEventListener(
  document,
  'scroll',
  () => {
    scrolledAt = Date.now()
    if ((open.value || showTimer) && !inCard(document.activeElement)) hide()
  },
  { capture: true, passive: true },
)
useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape' && open.value) hide()
})

// The keyboard: focus on a button or a link with a sum in it (not a click's focus).
useEventListener(document, 'focusin', (event: FocusEvent) => {
  const node = event.target
  if (!(node instanceof Element) || !node.matches(':focus-visible')) return
  const sum = sumOfFocus(node)
  if (sum) schedule(sum)
})
useEventListener(document, 'focusout', (event: FocusEvent) => {
  if (target.value && event.target instanceof Element && event.target.contains(target.value)) hide()
})

function allRates() {
  hide()
  void router.push({ query: settingsQuery(route.query, 'accounting', 'rates') })
}

onScopeDispose(hide)
</script>

<template>
  <TooltipRoot :open="open" @update:open="(value: boolean) => (open = value)">
    <TooltipContent
      v-if="target"
      :reference="target"
      side="top"
      :side-offset="8"
      class="flex w-[min(340px,calc(100vw-2rem))] flex-col gap-0 rounded-[10px] p-0 text-sm text-wrap"
      data-money-hover-card
    >
      <div ref="card" class="flex flex-col">
        <div class="p-3.5">
          <MoneyCard :key="`${currency}:${amount}:${at}`" :amount="amount" :currency="currency" :at="at" />
        </div>
        <div class="flex border-t border-border px-3.5 py-2.5">
          <Button variant="link" size="sm" class="h-auto px-0 text-sm" data-money-card-rates @click="allRates">
            {{ t('moneyCard.allRates') }} →
          </Button>
        </div>
      </div>
    </TooltipContent>
  </TooltipRoot>
</template>
