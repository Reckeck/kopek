<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { House, Percent } from 'lucide-vue-next'

import { Badge } from '@/shared/ui/badge'
import { Interactive } from '@/shared/ui/interactive'

import type { StandingLine } from '../lib/account-standing'

/**
 * A read-only line of an account's «Автоматизации» (Q107): what the app does by itself without an automation — the
 * deposit interest («Проценты по вкладу: 1-го числа») or a property's bills («ЖКХ: Квартира, 10-го»). It opens the
 * account whose terms book the interest, or the property.
 */
const props = defineProps<{ line: StandingLine }>()
const { t } = useI18n()

const text = computed(() => {
  const line = props.line
  if (line.kind === 'interest') return t('accountStanding.interest', { day: line.day })
  return line.day === null
    ? t('accountStanding.utility', { property: line.property })
    : t('accountStanding.utilityOn', { property: line.property, day: line.day })
})
const target = computed(() => ({
  name: 'wallet',
  params: { id: props.line.kind === 'interest' ? props.line.storeId : props.line.propertyId },
}))
</script>

<template>
  <li class="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0" :data-standing-row="props.line.kind">
    <Interactive as-child kind="row" bleed>
      <RouterLink
        :to="target"
        class="flex min-h-10 min-w-0 flex-1 items-center gap-3"
      >
        <Percent v-if="props.line.kind === 'interest'" class="size-4 shrink-0 text-muted-foreground" />
        <House v-else class="size-4 shrink-0 text-muted-foreground" />
        <span class="grid min-w-0 flex-1">
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate text-base font-medium">{{ text }}</span>
            <Badge v-if="props.line.via" variant="neutral" class="max-w-[45%] shrink-0 truncate">{{ props.line.via }}</Badge>
          </span>
          <span class="truncate text-sm text-muted-foreground">{{ t('accountStanding.self') }}</span>
        </span>
      </RouterLink>
    </Interactive>
  </li>
</template>
