<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Ещё» under the payments (budget rework W2, revised): the ways on from «Платежи» — the utilities, the reminders and,
 * at the advanced level, «Автоматизации» with their journal — as rows with a chevron, so they read as links to other
 * places and not as one more row of tabs.
 */
defineProps<{ rows: { key: string; to: RouteLocationRaw; icon: Component }[] }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-regular-links>
    <h3 class="px-4 pt-4 pb-2 text-base font-medium">{{ t('payments.more.title') }}</h3>
    <nav class="divide-y divide-border" :aria-label="t('payments.more.title')">
      <Button v-for="row in rows" :key="row.key" as-child variant="ghost" size="block" class="w-full gap-3 rounded-none px-4 py-0 font-normal">
        <RouterLink :to="row.to" :data-regular-link="row.key">
          <ListRow class="min-w-0 flex-1" :title="t(`payments.more.${row.key}.title`)" :subtitle="t(`payments.more.${row.key}.hint`)" :icon="row.icon" />
          <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
        </RouterLink>
      </Button>
    </nav>
  </Card>
</template>
