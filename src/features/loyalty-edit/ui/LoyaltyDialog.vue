<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { invalidateLoyalty } from '../model/invalidate'
import { useLoyaltyInfo } from '../model/use-loyalty-info'
import LoyaltyInfoFields from './LoyaltyInfoFields.vue'

/**
 * «Программа лояльности» of a bonus account: what its points are called, what one is worth, when some burn, how the
 * programme knows the user and which cards earn. «Сохранить» writes it (`set_loyalty_info`); a symbol another
 * programme already has is refused under the field.
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const queryClient = useQueryClient()

const state = useLoyaltyInfo()
const form = useFormValidation(state.rules, { resetOn: open })
watch(
  open,
  (now) => {
    if (now) state.load(props.store)
  },
  { immediate: true },
)

const save = useMutation({
  mutationFn: () =>
    call<Store>('set_loyalty_info', {
      input: { store_id: props.store.id, info: state.toInfo() } satisfies SetLoyaltyInfoInput,
    }),
  onSuccess: () => {
    invalidateLoyalty(queryClient)
    open.value = false
  },
  meta: { error: 'settings.saveFailed', success: 'settings.saved' },
})
</script>

<template>
  <Dialog v-model:open="open" plain size="form" overlay="loyalty-edit" :title="t('loyaltyEdit.title')">
    <form class="grid gap-4" data-loyalty-form @submit.prevent="form.submit(save.mutate, $event)">
      <LoyaltyInfoFields :state="state" :error="form.error" />
      <Button type="submit" class="h-11 w-full text-base" :loading="save.isPending.value" data-loyalty-save>{{ t('actions.save') }}</Button>
    </form>
  </Dialog>
</template>
