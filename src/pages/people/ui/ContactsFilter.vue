<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'

import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { CONTACT_SHOWS, type ContactShow } from '../lib/contacts-list'
import type { ContactsListData } from '../model/use-contacts-list'

/**
 * The search and the chips of «Контакты» (board 848766: a 44 px muted field, radius 12; pills 36). The board's
 * «Клиенты», «Поставщики» and «Дозаполнить» need the client and supplier roles of companies, which contacts do not have.
 */
const props = defineProps<{ list: ContactsListData; search?: boolean }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="props.search" class="relative min-w-0">
    <Search class="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
    <Input
      id="contacts-search"
      v-model="props.list.text.value"
      type="search"
      class="h-11 rounded-xl border-0 bg-muted pr-3 pl-11 text-base"
      :placeholder="t('peopleScreen.list.search')"
      :aria-label="t('peopleScreen.list.search')"
    />
  </div>
  <ToggleGroup
    :model-value="props.list.show.value"
    type="single"
    variant="chip"
    :spacing="2"
    class="flex-wrap justify-start"
    :aria-label="t('peopleScreen.list.show')"
    data-tour="contacts-filter"
    @update:model-value="(value) => value && (props.list.show.value = value as ContactShow)"
  >
    <ToggleGroupItem v-for="value in CONTACT_SHOWS" :key="value" :value="value" class="h-9 px-3 text-sm" :data-contacts-show="value">
      {{ t(`peopleScreen.list.shows.${value}`) }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
