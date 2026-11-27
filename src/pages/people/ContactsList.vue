<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { ContactEditor } from '@/features/contact-edit'

import { useContactSelection } from '@/shared/lib/contact-selection'
import { useIsPhone } from '@/shared/lib/phone'
import { SectionState } from '@/shared/ui/section-state'

import { rowsOfGroup } from './lib/contacts-list'
import { useContactsList } from './model/use-contacts-list'
import ContactsFilter from './ui/ContactsFilter.vue'
import ContactsGroup from './ui/ContactsGroup.vue'
import PeoplePanel from './ui/PeoplePanel.vue'

/**
 * «Контакты» (phone 848766, desktop 850008): every contact, people apart from companies and exchangers, narrowed by
 * the search and a chip. A phone opens the person; a desktop shows the picked one beside the list. «Новый ›» of «Люди»
 * opens the contact editor (board 848944); the new contact is opened or picked.
 */
const { t } = useI18n()
const isPhone = useIsPhone()
const list = useContactsList()
const people = computed(() => rowsOfGroup(list.rows.value, 'people'))
const companies = computed(() => rowsOfGroup(list.rows.value, 'companies'))
const { selectedId, select } = useContactSelection()
const router = useRouter()
const creating = ref(false)
function created(contact: Contact) {
  if (isPhone.value) void router.push({ name: 'people-contact', params: { id: contact.id } })
  else select(contact.id)
}
const picked = computed(() => list.rows.value.find((row) => row.id === selectedId.value)?.id ?? list.rows.value[0]?.id ?? '')
</script>

<template>
  <div :class="isPhone ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-2 items-start gap-6'" data-contacts-list>
    <div class="grid min-w-0 gap-4" :class="!isPhone && 'gap-6'">
      <div class="grid min-w-0 gap-3">
        <ContactsFilter :list="list" search />
      </div>
      <SectionState
        :loading="list.pending.value"
        :error="list.error.value"
        :empty="!list.rows.value.length"
        :empty-title="t('peopleScreen.list.empty')"
        :rows="5"
        @retry="list.refetch()"
      >
        <div class="grid min-w-0 gap-4 md:gap-6" data-tour="contacts-groups">
          <ContactsGroup
            :title="t('peopleScreen.list.people')"
            :rows="people"
            :currency="list.currency.value"
            :select="!isPhone"
            :action="t('peopleScreen.list.new')"
            @select="select"
            @action="creating = true"
          />
          <ContactsGroup :title="t('peopleScreen.list.companies')" :rows="companies" :currency="list.currency.value" :select="!isPhone" @select="select" />
        </div>
      </SectionState>
    </div>
    <PeoplePanel v-if="!isPhone && picked" :contact-id="picked" />
    <ContactEditor v-model:open="creating" @saved="created" />
  </div>
</template>
