<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { useContacts } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import { contactGroups } from '../lib/contact-draft'

/**
 * «Группа · Обмен ›» of the contact editor (board 848944): the groups the contacts already use, «Без группы», and a new
 * one typed in the search.
 */
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const open = ref(false)
const search = ref('')
const contacts = useContacts()
const groups = computed(() => contactGroups(contacts.data.value ?? []))
const needle = computed(() => search.value.trim())
const found = computed(() => groups.value.filter((group) => group.toLowerCase().includes(needle.value.toLowerCase())))
const fresh = computed(() => needle.value && !groups.value.some((group) => group.toLowerCase() === needle.value.toLowerCase()))

function pick(group: string) {
  model.value = group
  open.value = false
}
const ROW = 'h-auto w-full justify-start px-2 py-3 text-left font-normal'
</script>

<template>
  <PickerSheet v-model:open="open" v-model:search="search" overlay="contact-group" :title="t('contactEditor.group')" :search-label="t('contactEditor.groupSearch')">
    <template #trigger>
      <Button
        type="button"
        variant="ghost"
        class="h-auto min-h-11 w-full justify-between gap-3 rounded-none border-b border-border px-0 py-3 text-left font-normal hover:bg-transparent
          active:bg-transparent data-[state=open]:bg-transparent"
        data-contact-group
      >
        <span class="shrink-0 text-body text-muted-foreground">{{ t('contactEditor.group') }}</span>
        <span class="ml-auto min-w-0 truncate text-right text-body font-medium">{{ model || t('contactEditor.noGroup') }}</span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <Button type="button" variant="ghost" :class="[ROW, !model && 'bg-accent']" @click="pick('')">{{ t('contactEditor.noGroup') }}</Button>
    <Button v-for="group in found" :key="group" type="button" variant="ghost" :class="[ROW, group === model && 'bg-accent']" :aria-pressed="group === model" @click="pick(group)">
      <span class="truncate">{{ group }}</span>
    </Button>
    <Button v-if="fresh" type="button" variant="ghost" :class="ROW" data-contact-group-new @click="pick(needle)">
      <span class="truncate">{{ t('contactEditor.newGroup', { name: needle }) }}</span>
    </Button>
  </PickerSheet>
</template>
