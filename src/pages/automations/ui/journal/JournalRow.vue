<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, Check, ChevronRight, Clock, Minus } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { runMark, runTime } from '../../model/journal-days'

/**
 * A run in the journal (board 1032412): its mark, the rule, the time and what came of it, the sum,
 * «починить» when it broke. The row opens the rule; a run that waits opens its question.
 */
const props = defineProps<{ entry: JournalEntry }>()
const emit = defineEmits<{ open: [] }>()
const { t } = useI18n()

const MARK_ICON = { wait: Clock, done: Check, skip: Minus, error: AlertTriangle } as const
const mark = computed(() => runMark(props.entry))
const outcome = computed(() => {
  const said = props.entry.wait_id
    ? t('automations.journal.asksYou')
    : props.entry.note || t(`automations.status.${props.entry.status}`)
  // Q62: a run made «задним числом» says as of which day.
  return props.entry.as_of ? `${said} · ${t('backdate.asOf', { date: formatDayMonth(props.entry.as_of) })}` : said
})
const label = computed(() =>
  props.entry.wait_id ? t('automations.journal.confirmName', { name: props.entry.name }) : props.entry.name,
)
</script>

<template>
  <Button
    variant="ghost"
    class="h-auto w-full justify-start gap-3 rounded-none px-4 py-2.5 text-left font-normal whitespace-normal focus-visible:ring-inset
      focus-visible:ring-offset-0"
    :aria-label="label"
    :data-journal-row="props.entry.status"
    :data-journal-confirm="props.entry.wait_id || undefined"
    @click="emit('open')"
  >
    <IconBadge :icon="MARK_ICON[mark]" />
    <span class="grid min-w-0 flex-1">
      <span class="text-base font-medium">{{ props.entry.name }}</span>
      <span class="text-sm text-muted-foreground">{{ runTime(props.entry.at) }} · {{ outcome }}</span>
    </span>
    <span v-if="mark === 'error'" class="shrink-0 text-sm font-semibold text-destructive">{{ t('automations.journal.fix') }}</span>
    <span v-else-if="props.entry.money.amount && props.entry.money.currency" class="shrink-0 text-base font-semibold tabular-nums">
      <Money :amount="props.entry.money.amount" :currency="props.entry.money.currency" :decimals="0" />
    </span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
  </Button>
</template>
