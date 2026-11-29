<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

/**
 * «Похоже на ООО «Ромашка»» (board 861555): the two look-alike contacts side by side — how each was made, its ИНН, its
 * requisites — and «Это разные», after which the pair is never offered again. «Объединить» (moving operations, undo
 * for 30 days) is a later task, so the sheet offers only the parting.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ contact: Contact | null; other: Contact | null }>()
const { t } = useI18n()
const queryClient = useQueryClient()
const dismiss = useMutation({
  mutationFn: () =>
    call('dismiss_contact_duplicate', { input: { contact_id: props.contact?.id ?? '', other_id: props.other?.id ?? '' } }),
  onSuccess: () => {
    void queryClient.invalidateQueries({ queryKey: ['contacts'] })
    open.value = false
  },
  meta: { success: () => t('contactDuplicates.dismissed'), error: 'form.saveFailed' },
})
const sides = computed(() => [props.contact, props.other].filter((side): side is Contact => Boolean(side)))
function role(contact: Contact) {
  const profile = contact.kind === 'company' ? contact.company : undefined
  if (profile?.client) return t('companyFields.role.client')
  if (profile?.supplier) return t('companyFields.role.supplier')
  return t(`contactKind.${contact.kind}`)
}
function facts(contact: Contact) {
  const tax = contact.company?.requisites.tax_id
  const live = contact.accounts.filter((account) => account.active).length
  return [
    tax ? t('contactDuplicates.taxId', { value: tax }) : t('contactDuplicates.noRequisites'),
    t('contactDuplicates.requisites', { count: live }),
  ]
}
</script>

<template>
  <Dialog v-model:open="open" size="sheet" overlay="contact-duplicate" :title="t('contactDuplicates.title', { name: props.other?.name ?? '' })">
    <div class="grid gap-4" data-contact-duplicate>
      <p class="text-sm text-muted-foreground">
        {{ t('contactDuplicates.lead', { first: props.contact?.name ?? '', second: props.other?.name ?? '' }) }}
      </p>
      <div class="grid grid-cols-2 gap-2">
        <div v-for="side in sides" :key="side.id" class="grid min-w-0 content-start gap-0.5 rounded-xl bg-muted p-3" :data-contact-duplicate-side="side.id">
          <span class="truncate text-xs text-muted-foreground">{{ role(side) }}</span>
          <span class="truncate text-sm font-medium">{{ side.name }}</span>
          <span v-for="fact in facts(side)" :key="fact" class="truncate text-xs text-muted-foreground">{{ fact }}</span>
        </div>
      </div>
      <p class="flex gap-2 text-xs text-muted-foreground"><Info class="mt-0.5 size-3.5 shrink-0" />{{ t('contactDuplicates.mergeLater') }}</p>
    </div>
    <template #footer>
      <Button variant="outline" class="h-11 w-full text-base" :loading="dismiss.isPending.value" data-contact-duplicate-apart @click="dismiss.mutate()">
        {{ t('contactDuplicates.apart') }}
      </Button>
    </template>
  </Dialog>
</template>
