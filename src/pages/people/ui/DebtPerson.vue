<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { ContactEditor } from '@/features/contact-edit'
import { ContactPicker } from '@/features/contact-select'
import { useContactSummaries } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'

import { debtSide } from '../lib/people-balances'

/**
 * The person of a debt (board 849307: avatar 40, name 16 Medium, the debt under it, `›`): picks them from the contacts.
 * The board's «должен вам» needs the person's gender, so the line reads «вам должны 5 620 ₽». «+ Новый контакт» at the
 * end of the list opens the contact editor; the saved contact is picked.
 */
const props = defineProps<{ id?: string; invalid?: boolean; currency: string }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()
const summaries = useContactSummaries()
const net = computed(() => {
  const row = (summaries.data.value ?? []).find((entry) => entry.contact_id === model.value)
  return Number(row?.receivable_base ?? 0) - Number(row?.payable_base ?? 0)
})
const creating = ref(false)
const typed = ref('')
function create(name: string) {
  typed.value = name
  creating.value = true
}
</script>

<template>
  <ContactPicker v-model="model" required creatable @create="create">
    <template #trigger="{ contact }">
      <Button
        :id="props.id"
        type="button"
        variant="ghost"
        size="block"
        class="flex w-full items-center gap-3 rounded-none border-b px-0 py-2 hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent"
        :class="props.invalid ? 'border-destructive' : 'border-transparent'"
        :aria-invalid="props.invalid || undefined"
        data-debt-person
      >
        <InitialsAvatar :name="contact?.name ?? '?'" size="row" />
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-base font-medium" :class="!contact && 'text-muted-foreground'">{{ contact?.name ?? t('quickAdd.pickContact') }}</span>
          <span v-if="contact" class="truncate text-sm text-muted-foreground">
            {{ t(`peopleScreen.side.${debtSide(net)}`) }}
            <Money v-if="net" :amount="Math.abs(net)" :currency="props.currency" :decimals="0" />
          </span>
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </Button>
    </template>
  </ContactPicker>
  <ContactEditor v-model:open="creating" :name="typed" @saved="(contact) => (model = contact.id)" />
</template>
