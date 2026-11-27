<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'

import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { CONTACT_SHOWS, type ContactShow } from '../lib/contacts-list'
import type { ContactsListData } from '../model/use-contacts-list'
import ContactsLayoutToggle from './ContactsLayoutToggle.vue'

/**
 * The search and the chips of «Контакты» (board 848766: a 44 px muted field, radius 12; pills 36): «Все», «С долгом»,
 * «Клиенты · 4», «Поставщики · 2», «Дозаполнить · 2» (a counted chip with nobody in it hides unless picked), «Архив»;
 * on a phone then «по группам / списком» (owner 27.11; the desktop has it in the table's head).
 */
const props = defineProps<{ list: ContactsListData; search?: boolean }>()
const { t } = useI18n()
const shows = computed(() =>
  CONTACT_SHOWS.filter((value) => {
    const count = props.list.counts.value[value]
    return count === undefined || count > 0 || props.list.show.value === value
  }),
)
function label(value: ContactShow) {
  const count = props.list.counts.value[value]
  const name = t(`peopleScreen.list.shows.${value}`)
  return count ? `${name} · ${count}` : name
}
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
    <ToggleGroupItem v-for="value in shows" :key="value" :value="value" class="h-9 px-3 text-sm" :data-contacts-show="value">
      {{ label(value) }}
    </ToggleGroupItem>
  </ToggleGroup>
  <ContactsLayoutToggle v-if="props.search" v-model="props.list.layout.value" />
</template>
