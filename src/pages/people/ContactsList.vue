<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, Upload } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { useEventListener } from '@vueuse/core'

import { ContactEditor, ContactGroupDialog, ContactImportDialog } from '@/features/contact-edit'

import { pushBackLayer } from '@/shared/lib/back-stack'
import { useContactSelection } from '@/shared/lib/contact-selection'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { rowsOfGroup } from './lib/contacts-list'
import { useContactGroupActions } from './model/use-contact-group-actions'
import { useContactsList } from './model/use-contacts-list'
import ContactsFilter from './ui/ContactsFilter.vue'
import ContactsGroup from './ui/ContactsGroup.vue'
import ContactsPanel from './ui/ContactsPanel.vue'
import ContactsSectionCard from './ui/ContactsSectionCard.vue'
import ContactsTable from './ui/ContactsTable.vue'

/**
 * «Контакты» (phone 848766, desktop 850008): every contact — people, companies and exchangers — narrowed by a chip
 * (and the search on a phone). A phone shows «Люди» and «Компании и ИП» as cards and opens the contact; a desktop shows
 * the chips with «+ Новый контакт» and one table in the reading column; a row opens the picked contact as the sticky panel beside it
 * (`?contact=`), the window's height like the operation card, closed by «×», Esc or Back. «Новый» opens the contact
 * editor (boards 848944, 1010525); the new contact is opened or picked. «По группам» (owner 27.11, Q31) nests the
 * contacts under their groups — sticky, folding heads with the group's actions; «списком» is the plain list.
 */
const { t } = useI18n()
const isPhone = useIsPhone()
const list = useContactsList()
const people = computed(() => rowsOfGroup(list.rows.value, 'people'))
const companies = computed(() => rowsOfGroup(list.rows.value, 'companies'))
const grouped = computed(() => list.layout.value === 'groups')
/** The table's sections: the groups, or one headless section of every row. */
const tableSections = computed(() =>
  grouped.value ? list.sections.value : [{ group: '', rows: list.rows.value, net: 0, missingRate: false }],
)
const groups = useContactGroupActions()
const { selectedId, select, clear } = useContactSelection()
const router = useRouter()
const creating = ref(false)
const importing = ref(false)
function created(contact: Contact) {
  if (isPhone.value) void router.push({ name: 'people-contact', params: { id: contact.id } })
  else select(contact.id)
}
/** Only a contact still in the list stays picked. */
const picked = computed(() => (isPhone.value ? '' : (list.rows.value.find((row) => row.id === selectedId.value)?.id ?? '')))
// The open column is a layer: Back closes it first; Esc does too unless a dialog over it takes the key.
let release: (() => void) | null = null
watch(
  picked,
  (now) => {
    release?.()
    release = now ? pushBackLayer(clear) : null
  },
  { immediate: true },
)
onScopeDispose(() => release?.())
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !picked.value || event.defaultPrevented || document.querySelector('[data-dismissable-layer]')) return
  clear()
})
</script>

<template>
  <div v-if="isPhone" class="grid grid-cols-1 gap-4" data-contacts-list>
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
      <template #empty>
        <Button data-contacts-new @click="creating = true"><Plus class="size-4" />{{ t('contactsScreen.new') }}</Button>
      </template>
      <div class="grid min-w-0 gap-4" data-tour="contacts-groups">
        <template v-if="grouped">
          <ContactsSectionCard
            v-for="section in list.sections.value"
            :key="section.group"
            :section="section"
            :currency="list.currency.value"
            :collapsed="list.collapsed.value.includes(section.group)"
            :actions="groups.actionsOf(section)"
            @toggle="list.toggleGroup(section.group)"
          />
        </template>
        <template v-else>
          <ContactsGroup :title="t('peopleScreen.list.people')" :rows="people" :currency="list.currency.value" :action="t('peopleScreen.list.new')" @action="creating = true" />
          <ContactsGroup :title="t('peopleScreen.list.companies')" :rows="companies" :currency="list.currency.value" />
        </template>
      </div>
    </SectionState>
    <div class="flex flex-wrap gap-2">
      <!-- «По группам» has no «Люди · Новый ›» head: the new contact is at the list's end, beside the import. -->
      <Button v-if="grouped && list.rows.value.length" variant="outline" class="bg-card" data-contacts-new @click="creating = true">
        <Plus class="size-4" />{{ t('contactsScreen.new') }}
      </Button>
      <Button variant="outline" class="bg-card" data-contacts-import data-tour="contacts-import" @click="importing = true">
        <Upload class="size-4" />{{ t('contactImport.title') }}
      </Button>
    </div>
    <ContactEditor v-model:open="creating" @saved="created" />
    <ContactImportDialog v-model:open="importing" />
    <ContactGroupDialog v-model:open="groups.dialog.value.open" :mode="groups.dialog.value.mode" :group="groups.dialog.value.group" :contacts="groups.dialog.value.contacts" />
  </div>
  <PageColumn v-else data-contacts-list>
    <div class="flex min-w-0 flex-wrap items-center gap-4">
      <ContactsFilter :list="list" />
      <Button variant="outline" class="shrink-0 gap-2 px-3.5" data-contacts-import data-tour="contacts-import" @click="importing = true">
        <Upload class="size-4" />{{ t('contactImport.title') }}
      </Button>
      <Button class="shrink-0 gap-2 px-3.5" data-tour="contacts-new" data-contacts-new @click="creating = true">
        <Plus class="size-5" />{{ t('contactsScreen.new') }}
      </Button>
    </div>
    <SectionState
      :loading="list.pending.value"
      :error="list.error.value"
      :empty="!list.rows.value.length"
      :empty-title="t('peopleScreen.list.empty')"
      :rows="8"
      skeleton="table"
      @retry="list.refetch()"
    >
      <ContactsTable
        v-model:layout="list.layout.value"
        :sections="tableSections"
        :grouped="grouped"
        :collapsed="list.collapsed.value"
        :actions-of="groups.actionsOf"
        :currency="list.currency.value"
        :picked="picked"
        @select="select"
        @toggle="list.toggleGroup"
      />
    </SectionState>
    <ContactEditor v-model:open="creating" @saved="created" />
    <ContactImportDialog v-model:open="importing" />
    <ContactGroupDialog v-model:open="groups.dialog.value.open" :mode="groups.dialog.value.mode" :group="groups.dialog.value.group" :contacts="groups.dialog.value.contacts" />
    <!-- From the chips' row down, sticky under the top bar at the window's height, whatever the table's length (Q32). -->
    <template #panel>
      <ContactsPanel v-if="picked" :contact-id="picked" @close="clear" />
    </template>
  </PageColumn>
</template>
