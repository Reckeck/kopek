<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { nextTick, useTemplateRef, watch } from 'vue'
import { unrefElement, useEventListener } from '@vueuse/core'
import { X } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { DETAIL_PANEL_DOCK_CLASS } from './detail-panel.constants'
import type { DetailPanelFrom } from './detail-panel.types'

/**
 * The panel of what is picked, beside a desktop page's one reading column (owner, 27.11; the categories and contacts
 * pattern): a card with the content and «×». Esc closes it too, unless a dialog over the page takes its own Esc.
 * Docked (from `from` up) it sticks under the top bar at the scroller's full height and scrolls on its own (Q32).
 * `bare`: the content draws its own head with «×» and handles Esc / Back itself (the contact, the operation card).
 * `contentKey`: what is shown (Q85). Picking another item while the panel is open keeps the panel itself mounted — no
 * close/open, no width change — and only swaps the content keyed by it, scrolled back to the top. Callers never put
 * `:key` on the panel.
 */
const props = withDefaults(defineProps<{ from?: DetailPanelFrom; bare?: boolean; contentKey?: string }>(), {
  from: 'lg',
  bare: false,
  contentKey: undefined,
})
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const root = useTemplateRef('root')

watch(
  () => props.contentKey,
  async () => {
    await nextTick()
    const element = unrefElement(root)
    if (element instanceof HTMLElement) element.scrollTop = 0
  },
)

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (props.bare || event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return
  emit('close')
})
</script>

<template>
  <Card ref="root" flush :class="cn('relative min-w-0 overflow-hidden scrollbar-stable', DETAIL_PANEL_DOCK_CLASS[props.from])" data-detail-panel>
    <Button
      v-if="!props.bare"
      variant="ghost"
      size="icon-lg"
      class="absolute top-2 right-2"
      :aria-label="t('actions.close')"
      data-detail-panel-close
      @click="emit('close')"
    >
      <X class="size-5" />
    </Button>
    <div :key="props.contentKey" class="contents" data-detail-panel-content><slot /></div>
  </Card>
</template>
