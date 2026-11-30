<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CalendarCheck } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { canBook } from '../lib/book-skipped'
import type { RunActions } from '../model/use-run-actions'

/**
 * «Записать» beside a skipped run of a repeat (Q123, owner 30.11): books the run's planned day at once — the user is
 * answering now, so no «Записать?» comes first; a differing amount is asked in the host's `RunAmountSheet`. Shown
 * only when the core says the day is free (`book: 'available'`).
 */
const props = defineProps<{ entry: JournalEntry; runActions: RunActions }>()
const { t } = useI18n()
</script>

<template>
  <Button
    v-if="canBook(props.entry)"
    variant="outline"
    size="sm"
    class="shrink-0"
    data-book-skipped
    data-tour="journal-book"
    @click.stop="props.runActions.record(props.entry)"
  >
    <CalendarCheck class="size-4" />{{ t('bookSkipped.action') }}
  </Button>
</template>
