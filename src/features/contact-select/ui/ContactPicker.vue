<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, UserX } from 'lucide-vue-next'

import { useContacts } from '@/shared/api/queries'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { PickerAllRow } from '@/shared/ui/picker-all-row'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import ContactPickList from './ContactPickList.vue'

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
const current = computed(() => (contacts.data.value ?? []).find((contact) => contact.id === model.value))
const typed = computed(() => search.value.trim())

function pick(id: string) {
  model.value = id
  open.value = false
}
function create(name: string) {
  open.value = false
  emit('create', name)
}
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
    <ContactPickList :picked="model" :search="search" :creatable="props.creatable" @pick="pick" @create="create" />
  </PickerSheet>
</template>
