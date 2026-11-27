<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

/**
 * The picked row's panel beside a desktop table (like «Контакты», board 850008): the content and «×». Esc closes it too
 * — unless a dialog is open over the page, which takes its own Esc.
 */
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return
  emit('close')
})
</script>

<template>
  <Card flush class="relative min-w-0 p-6 lg:sticky lg:top-4" data-categories-panel>
    <Button variant="ghost" size="icon-lg" class="absolute top-3 right-3" :aria-label="t('actions.close')" data-categories-panel-close @click="emit('close')">
      <X class="size-5" />
    </Button>
    <slot />
  </Card>
</template>
