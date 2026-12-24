<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Flag, Plus } from 'lucide-vue-next'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { NewEventDialog } from '@/features/shared-event-create'
import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { interactiveVariants } from '@/shared/ui/interactive'

import { localDay } from '@/shared/lib/datetime'

import { eventGroup, type EventGroup } from './lib/event-phase'
import { SHARED_EVENTS_KEY } from './model/use-shared-event'

/**
 * All shared events (`/money/together`). The mockup has no board for the full list: it is the «События» card of «Люди»
 * (board 847604) for every event — the running ones, the ended ones still owed («Ждут расчёта»), then the settled and
 * archived — with «Новое событие» (850259).
 */
const { t } = useI18n()
const events = useQuery({
  queryKey: [...SHARED_EVENTS_KEY, 'list', true],
  queryFn: () => call<SharedEventSummary[]>('list_shared_events', { filter: { include_archived: true } }),
  placeholderData: keepPreviousData,
})
const GROUPS: readonly EventGroup[] = ['running', 'unsettled', 'past']
const groups = computed(() => {
  const today = localDay()
  const rows = events.data.value ?? []
  return GROUPS.map((key) => ({ key, rows: rows.filter((event) => eventGroup(event, today) === key) })).filter(
    (group) => group.rows.length,
  )
})
/** `?new=1` (the palette's «Новое событие») opens the new event's sheet at once and is dropped. */
const route = useRoute()
const router = useRouter()
const creating = ref(route.query.new === '1')
if (creating.value) void router.replace({ query: {} })
const ROW_CLASS = `flex items-center gap-3 px-4 ${interactiveVariants({ kind: 'row' })}`
const openAction = useOpenAction()
const eventTo = (id: string) => ({ name: 'money-together-event', params: { id } })
/** An event has no card of its own: its right click (a long press on touch) opens it. */
const menuOf = (id: string) => [openAction(() => void router.push(eventTo(id)))]
</script>

<template>
  <PageColumn data-events-page>
    <Button class="md:w-fit md:justify-self-end" data-tour="events-new" data-events-new @click="creating = true">
      <Plus class="size-5" />{{ t('eventScreen.new.title') }}
    </Button>
    <SectionState
      :loading="events.isPending.value"
      :error="events.error.value"
      :empty="!groups.length"
      :empty-title="t('eventScreen.list.empty')"
      :empty-description="t('eventScreen.list.emptyHint')"
      :empty-icon="Flag"
      @retry="events.refetch()"
    >
      <div class="grid gap-4 md:gap-6" data-tour="events-list">
        <Card v-for="group in groups" :key="group.key" flush class="overflow-hidden" :data-events-group="group.key">
          <h3 class="px-4 pt-4 pb-2 text-base font-medium">{{ t(`eventScreen.list.${group.key}`) }}</h3>
          <div class="divide-y divide-border">
            <RowMenu v-for="event in group.rows" :key="event.id" :actions="() => menuOf(event.id)" :sheet="{ title: event.title }">
            <RouterLink
              :to="eventTo(event.id)"
              :class="ROW_CLASS"
              :data-events-row="event.id"
            >
              <ListRow
                class="min-w-0 flex-1"
                size="large"
                :title="event.title"
                :subtitle="t('peopleScreen.peopleCount', { count: event.people_count }, event.people_count)"
                :icon="Flag"
              >
                <template #value><Money :amount="event.spent" :currency="event.currency" :decimals="0" /></template>
              </ListRow>
              <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
            </RouterLink>
            </RowMenu>
          </div>
        </Card>
      </div>
    </SectionState>
    <NewEventDialog v-model:open="creating" />
  </PageColumn>
</template>
