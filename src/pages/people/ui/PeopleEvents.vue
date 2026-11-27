<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight, Flag } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'

import type { PeopleData } from '../model/use-people'
import PeopleCardHeader from './PeopleCardHeader.vue'

/** «События» (board 847604): the open shared events with how many people and what they spent; «Новое ›» opens the new event's sheet (board 850259). */
const props = defineProps<{ people: PeopleData }>()
const emit = defineEmits<{ create: [] }>()
const { t } = useI18n()
const router = useRouter()
const openAction = useOpenAction()
const eventTo = (id: string) => ({ name: 'money-together-event', params: { id } })
/** An event has no card of its own: its right click (a long press on touch) opens it. */
const menuOf = (id: string) => [openAction(() => void router.push(eventTo(id)))]
</script>

<template>
  <Card v-if="props.people.openEvents.value.length" flush class="overflow-hidden" data-people-card="events">
    <PeopleCardHeader
      :title="t('peopleScreen.events')"
      :link="t('peopleScreen.newEvent')"
      :all-link="t('peopleScreen.allEvents')"
      :all-to="{ name: 'money-together' }"
      @action="emit('create')"
    />
    <div class="divide-y divide-border">
      <RowMenu v-for="event in props.people.openEvents.value" :key="event.id" :actions="() => menuOf(event.id)" :sheet="{ title: event.title }">
      <RouterLink
        :to="eventTo(event.id)"
        class="flex items-center gap-3 px-4 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none"
        :data-people-event="event.id"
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
</template>
