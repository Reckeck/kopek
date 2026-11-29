<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { useContactSummaries, useContacts } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'

import { contactPickGroups, recentContacts } from '../lib/contact-groups'
import ContactPickRow from './ContactPickRow.vue'

/**
 * The contact rows of a picker for the typed `search`: «Недавние» (unless `recent` is off), then people, companies and
 * exchangers apart. With `creatable` it ends in «+ Новый контакт» (board 05 «Новый контрагент»), emitting `create` with
 * the typed text. The body of `ContactPicker`, and the «Люди и компании» part of a transfer side's wallet picker (Q77).
 */
const props = withDefaults(defineProps<{ picked: string; search: string; creatable?: boolean; recent?: boolean }>(), { recent: true })
const emit = defineEmits<{ pick: [id: string]; create: [name: string] }>()
const { t } = useI18n()

const contacts = useContacts()
const summaries = useContactSummaries()
const groups = computed(() => contactPickGroups(contacts.data.value ?? [], props.search, props.picked))
const recent = computed(() => (props.recent ? recentContacts(contacts.data.value ?? [], summaries.data.value ?? [], props.search) : []))
const typed = computed(() => props.search.trim())
const SECTION = 'px-2 pt-2 pb-1 text-2xs font-medium text-muted-foreground'
</script>

<template>
  <template v-if="recent.length">
    <h3 :class="SECTION">{{ t('quickAdd.recent') }}</h3>
    <ContactPickRow v-for="contact in recent" :key="`recent-${contact.id}`" :contact="contact" :picked="contact.id === props.picked" @pick="emit('pick', contact.id)" />
  </template>
  <template v-for="group in groups" :key="group.kind">
    <h3 :class="SECTION" :data-contact-pick-group="group.kind">{{ t(`contactPicker.group.${group.kind}`) }}</h3>
    <ContactPickRow v-for="contact in group.contacts" :key="contact.id" :contact="contact" :picked="contact.id === props.picked" @pick="emit('pick', contact.id)" />
  </template>
  <p v-if="!groups.length && !props.creatable" class="py-6 text-center text-sm text-muted-foreground">{{ t('contactPicker.nothing') }}</p>
  <Button
    v-if="props.creatable"
    type="button"
    variant="ghost"
    class="h-12 w-full justify-start gap-2.5 rounded-sm px-2 text-left text-sm font-medium hover:bg-hover focus-visible:bg-hover md:h-10"
    data-contact-create
    @click="emit('create', typed)"
  >
    <span class="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-border [&_svg]:size-4"><Plus aria-hidden="true" /></span>
    <span class="truncate">{{ typed ? t('contactPicker.newNamed', { name: typed }) : t('contacts.new') }}</span>
  </Button>
</template>
