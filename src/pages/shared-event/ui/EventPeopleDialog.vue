<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BookUser } from 'lucide-vue-next'

import { EventPeopleChips } from '@/features/shared-event-create'
import { currencySymbol } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'
import { Label } from '@/shared/ui/label'

import { useEventPeople } from '../model/use-event-people'
import { useMakeContact } from '../model/use-make-contact'
import { useShareOverrides } from '../model/use-share-overrides'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Участники и доли» of an open event: who takes part (the chips of «Новое событие» — a contact or a guest is added or
 * dropped at once), a guest turned into a contact, and a total typed by hand for a person instead of the split's one.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ data: SharedEventData }>()
const { t } = useI18n()
const people = useEventPeople(props.data)
const asking = computed({ get: () => people.asking.value !== null, 
  set: (now) => {
    if (!now) people.asking.value = null
  },
})
const overrides = useShareOverrides(props.data, open, () => (open.value = false))
const makeContact = useMakeContact()

const rows = computed(() =>
  (props.data.view.value?.people ?? []).map((person) => ({
    id: person.id,
    name: props.data.nameOf(person.id),
    share: String(Number(person.share)),
    guest: person.kind === 'guest',
  })),
)
const toContact = (id: string, name: string) => {
  const eventId = props.data.event.value?.id
  if (eventId) makeContact.mutate({ eventId, participantId: id, name })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="event-people-form"
    size="sheet"
    overlay="event-people"
    :title="t('eventScreen.people.title')"
    :description="t('eventScreen.people.description')"
    :submit-label="t('eventScreen.people.save')"
    :pending="overrides.save.isPending.value"
    @submit="overrides.submit"
  >
    <div class="grid gap-2" data-event-people-edit>
      <Label>{{ t('eventScreen.new.people') }}</Label>
      <EventPeopleChips :draft="people.draft" />
    </div>
    <div class="grid gap-1" data-event-share-fields>
      <Label>{{ t('eventScreen.people.sharesTitle') }}</Label>
      <p class="text-sm text-muted-foreground">{{ t('eventScreen.people.sharesHint') }}</p>
      <p v-if="props.data.view.value?.overrides_invalid" class="text-sm text-destructive" data-event-overrides-invalid>
        {{ t('eventScreen.people.invalid') }}
      </p>
      <div v-for="row in rows" :key="row.id" class="flex items-start gap-2 py-1" :data-event-share-row="row.id">
        <InitialsAvatar :name="row.name" size="sm" class="mt-1.5" />
        <Label :for="`event-share-${row.id}`" class="mt-3 min-w-0 flex-1 truncate">{{ row.name }}</Label>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          class="mt-2"
          :class="{ invisible: !row.guest }"
          :tabindex="row.guest ? undefined : -1"
          :aria-hidden="row.guest ? undefined : true"
          :aria-label="t('eventScreen.people.makeContact', { name: row.name })"
          :title="t('eventScreen.people.makeContact', { name: row.name })"
          data-event-make-contact
          @click="toContact(row.id, row.name)"
        >
          <BookUser class="size-4" />
        </Button>
        <FormField class="w-36 shrink-0" :error="overrides.form.error(`total-${row.id}`)">
          <AmountInput
            :id="`event-share-${row.id}`"
            v-model="overrides.totals[row.id]"
            :calculator="false"
            :placeholder="row.share"
            :aria-invalid="Boolean(overrides.form.error(`total-${row.id}`)) || undefined"
            :data-event-share-input="row.id"
          >
            <template #suffix>{{ currencySymbol(props.data.currency.value) }}</template>
          </AmountInput>
        </FormField>
      </div>
    </div>
    <ConfirmDialog
      v-model:open="asking"
      overlay="event-person-remove"
      :title="t('eventScreen.people.removeTitle', { name: people.asking.value?.name ?? '' })"
      :description="t('eventScreen.people.removeBody')"
      :confirm-label="t('eventScreen.people.removeConfirm')"
      @confirm="people.confirmRemove"
    />
  </FormDialog>
</template>
