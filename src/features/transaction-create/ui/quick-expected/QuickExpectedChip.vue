<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Clock, X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { type QuickExpected, windowText } from '../../lib/quick-expected'

/** «В пути · 23–25 ноя ×» (boards «Quick add — … in transit / planned»): the state in place of the date; × makes it an ordinary operation again. */
const expected = defineModel<QuickExpected | null>({ required: true })
const { t } = useI18n()
</script>

<template>
  <span v-if="expected" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary pl-3 text-sm text-primary-foreground" data-quick-expected-chip>
    <Clock class="size-4" aria-hidden="true" />
    {{ t(`quickExpected.chip.${expected.state}`, { range: windowText(expected) }) }}
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      class="rounded-full text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
      :aria-label="t('quickExpected.clear')"
      data-quick-expected-clear
      @click="expected = null"
    >
      <X class="size-4" />
    </Button>
  </span>
</template>
