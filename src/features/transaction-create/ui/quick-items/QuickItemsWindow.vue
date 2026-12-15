<script setup lang="ts">
import { computed, inject, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { ArrowLeft } from 'lucide-vue-next'

import { ProductChoice, type ProductPick } from '@/entities/product'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { filledItems } from '../../lib/purchase-items'
import { itemsWithProduct, lineOfPick } from '../../lib/purchase-items-fill'
import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'
import QuickItemEditor from './QuickItemEditor.vue'
import QuickItemsList from './QuickItemsList.vue'

/**
 * The window of «Что купили» (purchase-items W4): a sheet on a phone, a dialog on a desktop, with three steps — the
 * lines, choosing a product, one line. Every step writes into the form at once, so nothing is lost on the way out.
 * «←», Esc and the system «Back» go one step back, «×», the backdrop and «Готово» return to the form.
 */
type Step = { name: 'list' } | { name: 'choose'; at: number | null } | { name: 'line'; at: number }
const props = defineProps<{ error?: string }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const items = inject(QUICK_FOREIGN)?.items

const open = ref(false)
const step = ref<Step>({ name: 'list' })
const search = ref('')
const line = computed(() => (step.value.name === 'line' ? form.value.items[step.value.at] : undefined))
const title = computed(() => t(`quickItems.window.${step.value.name}`))

function show(start: 'choose' | 'list') {
  step.value = start === 'list' ? { name: 'list' } : { name: 'choose', at: null }
  open.value = true
}
defineExpose({ show })

function close(isOpen: boolean) {
  open.value = isOpen
  if (isOpen) return
  items?.prune()
  if (step.value.name === 'line' && !line.value) step.value = { name: 'list' }
}
const body = ref<HTMLElement | null>(null)
async function toList() {
  items?.prune()
  step.value = { name: 'list' }
  await nextTick()
  // By touch nothing is focused: a ring on a button nobody pressed only distracts.
  if (!phone.value) body.value?.querySelector<HTMLElement>('[data-quick-item-add]')?.focus()
}
async function toChoice(at: number | null = null) {
  step.value = { name: 'choose', at }
  await nextTick()
  // A phone shows the whole list first; its keyboard comes with a tap on the search.
  if (!phone.value) body.value?.querySelector<HTMLElement>('[data-picker-search] input')?.focus()
}
/** One more product: an empty line left behind does not stay. */
function another() {
  items?.prune()
  void toChoice()
}
function back() {
  if (step.value.name === 'choose' && step.value.at !== null) {
    step.value = { name: 'line', at: step.value.at }
    return
  }
  // The form is replaced as a whole when a line goes, so what stays is counted before.
  if (filledItems(form.value.items).length) void toList()
  else close(false)
}

function picked(pick: ProductPick) {
  const at = step.value.name === 'choose' ? step.value.at : null
  search.value = ''
  if (at !== null && form.value.items[at]) {
    form.value.items[at] = lineOfPick(form.value.items[at], pick)
    step.value = { name: 'line', at }
    return
  }
  form.value.items = itemsWithProduct(form.value.items, pick)
  step.value = { name: 'line', at: form.value.items.length - 1 }
}
/** A price without a name (W1.1): a new line, or the name taken off the line being changed. */
function barePrice() {
  const at = step.value.name === 'choose' ? step.value.at : null
  const changed = at === null ? undefined : form.value.items[at]
  if (changed) {
    changed.title = ''
    delete changed.productId
    step.value = { name: 'line', at: at as number }
  } else if (items) step.value = { name: 'line', at: items.add() }
}
const aside = () => (step.value.name === 'choose' ? barePrice() : another())
const done = () => (step.value.name === 'line' ? void toList() : close(false))

/** Esc (the system «Back» sends it too) belongs to the step while nothing floats over the window. */
useEventListener(
  window,
  'keydown',
  (event) => {
    if (event.key !== 'Escape' || !open.value || step.value.name === 'list') return
    const top = [...document.querySelectorAll('[data-dismissable-layer]')].at(-1)
    if (!body.value || !top?.contains(body.value)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    back()
  },
  { capture: true },
)
</script>

<template>
  <Dialog :open="open" :title="title" size="sheet" overlay="quick-items" plain @update:open="close">
    <template #title>
      <span class="flex items-center gap-1">
        <Button
          v-if="step.name !== 'list'"
          type="button"
          variant="ghost"
          size="icon"
          class="-my-1 -ml-3 rounded-full"
          :aria-label="t('actions.back')"
          data-quick-items-back
          @click="back"
        >
          <ArrowLeft class="size-5" aria-hidden="true" />
        </Button>
        <span class="truncate">{{ title }}</span>
      </span>
    </template>
    <div ref="body" :data-quick-items-step="step.name">
      <QuickItemsList
        v-if="step.name === 'list'"
        v-model:form="form"
        :error="props.error"
        @add="toChoice()"
        @edit="step = { name: 'line', at: $event }"
      />
      <ProductChoice
        v-else-if="step.name === 'choose'"
        v-model:search="search"
        class="h-[min(30rem,58dvh)]"
        :currency="items?.code.value ?? ''"
        :category-id="form.categories[0]"
        data-tour="quick-items-choose"
        @pick="picked"
      />
      <QuickItemEditor
        v-else-if="line"
        v-model:item="form.items[step.at]"
        :error="props.error"
        @rename="toChoice(step.at)"
        @done="toList"
      />
    </div>
    <template #footer>
      <Button v-if="step.name !== 'list'" type="button" variant="outline" size="lg" class="flex-1" data-quick-items-aside @click="aside">
        {{ t(step.name === 'choose' ? 'quickItems.bare' : 'quickItems.next') }}
      </Button>
      <Button v-if="step.name !== 'choose'" type="button" size="lg" class="flex-1" data-quick-items-done @click="done">
        {{ t('quickItems.done') }}
      </Button>
    </template>
  </Dialog>
</template>
