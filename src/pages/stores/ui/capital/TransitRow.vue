<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Clock } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import type { ExpectedLine } from '@/entities/expected'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «В пути» among the classes of «Из чего состоит» (board «Portfolio — in transit», v34-q2): own money between own
 * accounts — still capital, not spendable. The line names the first item on the way and its date.
 */
const props = defineProps<{ total: number; lines: readonly ExpectedLine[]; currency?: string }>()
const { t } = useI18n()
const subtitle = computed(() => {
  const [first, ...rest] = props.lines
  if (!first) return ''
  const more = rest.length ? ` · +${rest.length}` : ''
  return `${first.title} · ${first.subtitle}${more}`
})
</script>

<template>
  <div class="px-4" data-capital-transit data-tour="capital-transit">
    <ListRow size="large" :title="t('expected.capital.transit')" :subtitle="subtitle" :icon="Clock">
      <template #value>
        <span class="flex flex-col items-end">
          <Money :amount="props.total" :currency="props.currency" :decimals="0" />
          <span class="text-xs text-muted-foreground">{{ t('expected.capital.transitHint') }}</span>
        </span>
      </template>
    </ListRow>
  </div>
</template>
