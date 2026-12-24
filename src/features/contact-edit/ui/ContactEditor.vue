<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Plus } from 'lucide-vue-next'

import { useAreas } from '@/shared/lib/areas'
import { required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { PICKER_ROW } from '@/shared/ui/interactive'
import { hasRequisites } from '../lib/company-fields'
import { type KindSections, contactDraft, kindSections, requisiteDetail, requisiteTitle, withSection } from '../lib/contact-draft'
import { REQUISITE_ICONS } from '../lib/requisite-icons'
import { useContactArchive } from '../model/use-contact-archive'
import { useCompanyCheck } from '../model/use-company-check'
import { useContactSave } from '../model/use-contact-save'
import CompanyDocFields from './CompanyDocFields.vue'
import CompanyFields from './CompanyFields.vue'
import ContactGroupRow from './ContactGroupRow.vue'
import KindFields from './KindFields.vue'
import RequisiteDialog from './RequisiteDialog.vue'

/**
 * «Контакт» (phone 848944, desktop 1010525): the name, «Человек | Компания / ИП | Обменник», the group, the requisites
 * (a row opens one, «+ Реквизит» on the right of their heading adds one — its kind is found from the text) and «Сохранить». A new contact without
 * `contact`. Each kind has its own fields (owner 27.11): a company its roles, country set and requisites (boards
 * 859394…860282, checked by `check_contact` before the save), a person a birthday, an exchanger a platform and P2P.
 */
const open = defineModel<boolean>('open', { required: true })
/** `name` starts a new contact with a name typed elsewhere (a picker's search), `kind` as that kind (an employer: a company). */
const props = defineProps<{ contact?: Contact | null; name?: string; kind?: ContactKind }>()
const emit = defineEmits<{ saved: [contact: Contact] }>()
const { t } = useI18n()

const KINDS: ContactKind[] = ['person', 'company', 'exchanger']
const draft = ref<ContactDraft>(contactDraft(null))
/** A registry's name fills an empty name only (T150). */
const named = (name: string) => {
  if (!draft.value.name.trim()) draft.value.name = name
}
const sections = ref<KindSections>(kindSections(null))
/** «Действует с» shows when the company already has requisites: a change of them becomes a dated version. */
const dated = computed(() => hasRequisites(props.contact?.company))
let base: ContactDraft | undefined
const check = useCompanyCheck()
watch(open, (now) => {
  if (!now) return
  const today = new Date()
  draft.value = contactDraft(props.contact ?? null)
  sections.value = kindSections(props.contact ?? null, today)
  if (!props.contact && props.name) draft.value.name = props.name
  if (!props.contact && props.kind) draft.value.kind = props.kind
  base = props.contact ? contactDraft(props.contact, today) : undefined
  check.reset()
})

/** Bank details are the advanced level's to add; the ones a contact has stay and open (D2). */
const areas = useAreas()
const canAddRequisite = computed(() => areas.on.value.advanced)
const showRequisites = computed(() => canAddRequisite.value || draft.value.accounts.length > 0)
const editing = ref<number | null>(null)
const requisiteOpen = ref(false)
const editedAccount = computed(() => (editing.value === null ? null : (draft.value.accounts[editing.value] ?? null)))
function openRequisite(index: number | null) {
  editing.value = index
  requisiteOpen.value = true
}
function saveRequisite(account: ContactAccount) {
  const accounts = [...draft.value.accounts]
  if (editing.value === null) accounts.push(account)
  else accounts[editing.value] = account
  draft.value = { ...draft.value, accounts }
}
function removeRequisite() {
  if (editing.value === null) return
  draft.value = { ...draft.value, accounts: draft.value.accounts.filter((_, index) => index !== editing.value) }
}
const line = (account: ContactAccount) =>
  [t(`contactEditor.detail.${account.kind}`), requisiteDetail(account, currencySymbol)].filter(Boolean).join(' · ')

function pickKind(value: unknown) {
  if (typeof value === 'string' && KINDS.includes(value as ContactKind)) draft.value.kind = value as ContactKind
}

const form = useFormValidation(() => ({ name: required(draft.value.name) }), { resetOn: open })
const save = useContactSave((contact) => {
  open.value = false
  emit('saved', contact)
})
const archive = useContactArchive(() => (open.value = false))
const formEl = ref<HTMLFormElement | null>(null)
function submit(event: Event) {
  form.submit(async () => {
    const full = withSection(draft.value, sections.value)
    if (await check.verify(full, formEl.value)) save.mutate({ draft: full, id: props.contact?.id, base })
  }, event)
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="contact-editor" :title="t('contactEditor.title')">
    <form id="contact-editor-form" ref="formEl" class="@container grid gap-1" data-contact-editor @submit.prevent="submit">
      <FormField for="contact-editor-name" :label="t('contactEditor.name')" required :error="form.error('name')">
        <Input id="contact-editor-name" v-model="draft.name" class="text-base" autocomplete="off" data-contact-name />
      </FormField>
      <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" data-contact-kind :model-value="draft.kind" @update:model-value="pickKind">
        <ToggleGroupItem v-for="kind in KINDS" :key="kind" :value="kind" class="flex-1">{{ t(`contactEditor.kind.${kind}`) }}</ToggleGroupItem>
      </ToggleGroup>
      <CompanyFields v-if="draft.kind === 'company'" v-model="sections.company" :problems="check.problems.value" :dated="dated" @edited="check.edited" @named="named" />
      <KindFields v-else v-model="sections" :kind="draft.kind" />
      <ContactGroupRow v-model="draft.group" />
      <div v-if="showRequisites" class="flex items-center justify-between gap-3 pt-3">
        <p class="text-xs text-muted-foreground">{{ t('contactEditor.requisites') }}</p>
        <Button
          v-if="canAddRequisite"
          type="button"
          variant="outline"
          size="sm"
          class="gap-1.5 rounded-full border-dashed bg-transparent font-normal"
          data-contact-add-requisite
          @click="openRequisite(null)"
        >
          <Plus class="size-4" />{{ t('contactEditor.addRequisite') }}
        </Button>
      </div>
      <!-- No hairline under the last requisite (owner 27.11). -->
      <div v-if="showRequisites" class="divide-y divide-border" data-contact-requisites>
        <Button
          v-for="(account, index) in draft.accounts"
          :key="account.id || `new-${index}`"
          type="button"
          variant="row"
          size="block"
          :class="[PICKER_ROW, 'flex justify-start']"
          :data-contact-requisite="index"
          @click="openRequisite(index)"
        >
          <IconBadge :icon="REQUISITE_ICONS[account.kind]" size="row" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ requisiteTitle(account) }}</span>
            <span class="truncate text-sm text-muted-foreground">{{ line(account) }}</span>
          </span>
          <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
        </Button>
      </div>
      <CompanyDocFields v-if="draft.kind === 'company'" v-model="sections.company" :problems="check.problems.value" @edited="check.edited" />
      <p class="pt-1 text-xs text-muted-foreground">{{ t('contactEditor.hint') }}</p>
      <Button size="lg" type="submit" class="mt-1 w-full" :loading="save.isPending.value" data-contact-save>{{ t('actions.save') }}</Button>
      <Button
        v-if="props.contact"
        type="button"
        variant="outline"
        class="w-full"
        :loading="archive.isPending.value"
        data-contact-archive
        data-tour="contact-archive"
        @click="archive.mutate({ contact: props.contact, archived: !props.contact.archived })"
      >
        {{ t(props.contact.archived ? 'contactEditor.unarchive' : 'contactEditor.archive') }}
      </Button>
    </form>
    <RequisiteDialog v-model:open="requisiteOpen" :account="editedAccount" @save="saveRequisite" @remove="removeRequisite" />
  </Dialog>
</template>
