<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

/**
 * The panel of what is picked, beside a desktop page's one reading column (owner, 27.11; the categories and contacts
 * pattern): a card with the content and «×». Esc closes it too, unless a dialog over the page takes its own Esc.
 * Taller than the window, it scrolls on its own while it sticks beside the column.
 */
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return
  emit('close')
})
</script>

<template>
  <Card flush class="relative min-w-0 overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:[scrollbar-gutter:stable]" data-detail-panel>
    <Button variant="ghost" size="icon-lg" class="absolute top-2 right-2" :aria-label="t('actions.close')" data-detail-panel-close @click="emit('close')">
      <X class="size-5" />
    </Button>
    <slot />
  </Card>
</template>
