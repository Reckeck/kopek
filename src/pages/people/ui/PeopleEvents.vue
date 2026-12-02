<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Flag } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'
import { SectionState } from '@/shared/ui/section-state'

import type { PeopleData } from '../model/use-people'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «События» (board 847604; owner 27.11, Q34): the open shared events with how many people and what they spent, always
 * shown with «Все ›». With no open event the first step is «Новое событие» (board 850259). `newLink`: the head also
 * carries «Новое ›» (the phone, where the page header holds no «Новое событие»). Shared events are the advanced level's:
 * at the simple level the card shows only the events that exist, no creating and no «Все ›» (D2).
 */
const props = defineProps<{ people: PeopleData; newLink?: boolean }>()
const emit = defineEmits<{ create: [] }>()
const { t } = useI18n()
const areas = useAreas()
const advanced = computed(() => areas.on.value.advanced)
/** The simple level cannot tell yet whether the card stays: a skeleton of its height holds the place (rule 17). */
const undecided = computed(() => !areas.known.value || props.people.events.isPending.value)
const shown = computed(() => advanced.value || props.people.openEvents.value.length > 0)
const router = useRouter()
const openAction = useOpenAction()
const eventTo = (id: string) => ({ name: 'money-together-event', params: { id } })
/** An event has no card of its own: its right click (a long press on touch) opens it. */
const menuOf = (id: string) => [openAction(() => void router.push(eventTo(id)))]
const ROW_CLASS = 'flex items-center gap-3 px-4 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none'
</script>

<template>
  <Card v-if="shown" flush class="overflow-hidden" data-tour="people-events" data-people-card="events">
    <PeopleCardHeader
      :title="t('peopleScreen.events')"
      :link="advanced && props.newLink ? t('peopleScreen.newEvent') : undefined"
      :all-link="advanced ? t('peopleScreen.allEvents') : undefined"
      :all-to="advanced ? { name: 'money-together' } : undefined"
      @action="emit('create')"
    />
    <SectionState
      compact
      :loading="props.people.events.isPending.value"
      :error="props.people.events.error.value"
      :empty="!props.people.openEvents.value.length"
      :empty-title="t('peopleScreen.noEvents')"
      :empty-description="t('peopleScreen.noEventsHint')"
      :rows="2"
      @retry="props.people.events.refetch()"
    >
      <template v-if="advanced" #empty>
        <Button variant="outline" data-people-events-first @click="emit('create')">{{ t('eventScreen.new.title') }}</Button>
      </template>
      <div class="divide-y divide-border">
        <RowMenu v-for="event in props.people.openEvents.value" :key="event.id" :actions="() => menuOf(event.id)" :sheet="{ title: event.title }">
          <RouterLink :to="eventTo(event.id)" :class="ROW_CLASS" :data-people-event="event.id">
            <ListRow
              class="min-w-0 flex-1"
              :title="event.title"
              :subtitle="t('peopleScreen.peopleCount', { count: event.people_count }, event.people_count)"
              :icon="Flag"
            >
              <template #value><Money :amount="event.spent" :currency="event.currency" :decimals="0" /></template>
            </ListRow>
          </RouterLink>
        </RowMenu>
      </div>
    </SectionState>
  </Card>
  <Skeleton v-else-if="undecided" class="h-32 rounded-xl" data-people-events-pending />
</template>
