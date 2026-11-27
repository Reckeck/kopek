<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, Plus, UserX } from 'lucide-vue-next'

import { useContactSummaries, useContacts } from '@/shared/api/queries'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { PickerAllRow } from '@/shared/ui/picker-all-row'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import { contactPickGroups, recentContacts } from '../lib/contact-groups'
import ContactPickRow from './ContactPickRow.vue'

/**
 * The counterparty of an operation: the saved contacts (not archived) in a bottom sheet with a search field —
 * «Без контрагента» on top, «Недавние», then people, companies and exchangers apart, each row with its round mark.
 * `''` means nobody. Choosing stays here (rule 14). A caller's own `#trigger` (one focusable element, given the picked
 * `contact`) replaces the button; `required` drops the «no counterparty» row. With `creatable` the list ends in
 * «+ Новый контакт» (board 05 «Новый контрагент»): it closes the sheet and emits `create` with the typed text; the
 * caller opens the contact editor.
 */
const props = defineProps<{ id?: string; invalid?: boolean; required?: boolean; creatable?: boolean }>()
const emit = defineEmits<{ create: [name: string] }>()
const model = defineModel<string>({ default: '' })
const { t } = useI18n()
const open = ref(false)
const search = ref('')

const contacts = useContacts()
const summaries = useContactSummaries()
const current = computed(() => (contacts.data.value ?? []).find((contact) => contact.id === model.value))
const groups = computed(() => contactPickGroups(contacts.data.value ?? [], search.value, model.value))
const recent = computed(() => recentContacts(contacts.data.value ?? [], summaries.data.value ?? [], search.value))
const typed = computed(() => search.value.trim())

function pick(id: string) {
  model.value = id
  open.value = false
}
function create() {
  const name = typed.value
  open.value = false
  emit('create', name)
}
const SECTION = 'px-2 pt-2 pb-1 text-2xs font-medium text-muted-foreground'
</script>

<template>
  <PickerSheet v-model:open="open" v-model:search="search" overlay="contact-select" :title="t('quickAdd.contact')" :search-label="t('quickAdd.searchContact')">
    <template #trigger>
      <slot name="trigger" :contact="current">
        <Button
          :id="props.id"
          type="button"
          variant="outline"
          :aria-invalid="props.invalid || undefined"
          :class="cn('w-full justify-between gap-2 px-3 font-normal', !current && 'text-muted-foreground', props.invalid && 'border-destructive')"
        >
          <span class="truncate">{{ current?.name ?? t('quickAdd.pickContact') }}</span>
          <ChevronDown class="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </slot>
    </template>
    <PickerAllRow v-if="!props.required && !typed" :label="t('quickAdd.noContact')" :icon="UserX" :active="!model" @pick="pick('')" />
    <template v-if="recent.length">
      <h3 :class="SECTION">{{ t('quickAdd.recent') }}</h3>
      <ContactPickRow v-for="contact in recent" :key="`recent-${contact.id}`" :contact="contact" :picked="contact.id === model" @pick="pick(contact.id)" />
    </template>
    <template v-for="group in groups" :key="group.kind">
      <h3 :class="SECTION" :data-contact-pick-group="group.kind">{{ t(`contactPicker.group.${group.kind}`) }}</h3>
      <ContactPickRow v-for="contact in group.contacts" :key="contact.id" :contact="contact" :picked="contact.id === model" @pick="pick(contact.id)" />
    </template>
    <p v-if="!groups.length && !props.creatable" class="py-6 text-center text-sm text-muted-foreground">{{ t('contactPicker.nothing') }}</p>
    <Button
      v-if="props.creatable"
      type="button"
      variant="ghost"
      class="h-12 w-full justify-start gap-3 rounded-sm px-2 text-left text-sm font-medium"
      data-contact-create
      @click="create"
    >
      <span class="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-border [&_svg]:size-4"><Plus aria-hidden="true" /></span>
      <span class="truncate">{{ typed ? t('contactPicker.newNamed', { name: typed }) : t('contacts.new') }}</span>
    </Button>
  </PickerSheet>
</template>
