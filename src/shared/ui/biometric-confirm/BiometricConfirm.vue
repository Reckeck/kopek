<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { Fingerprint } from 'lucide-vue-next'

import { call, parseError } from '@/shared/api/ipc'
import { SECURITY_STATE_QUERY_KEY, useSecurityState } from '@/shared/api/security-state'
import { Button } from '@/shared/ui/button'

import { type BiometricConfirmReason, confirmReasonFor } from './biometric-confirm.constants'

/**
 * «Confirm with fingerprint» beside a password the open vault asks for again. It is drawn only while the
 * backend says quick entry can be used (level 3, bound, inside its 7-day window); a tap asks the OS for the
 * gesture and hands a one-shot token to the host, which sends it instead of the password. Any failure leaves
 * the typed password as the way on and says why in a short line.
 */
const props = defineProps<{ purpose: BiometricPurpose; disabled?: boolean }>()
const emit = defineEmits<{ confirmed: [token: string] }>()

const { t } = useI18n()
const queryClient = useQueryClient()
const security = useSecurityState()
const shown = computed(() => security.data.value?.biometric === 'enabled')
const reason = ref<BiometricConfirmReason | null>(null)

const confirm = useMutation({
  mutationFn: () => call<BiometricConfirmation>('biometric_confirm', { purpose: props.purpose }),
  onSuccess: (confirmation) => {
    reason.value = null
    emit('confirmed', confirmation.token)
  },
  onError: (err) => {
    reason.value = confirmReasonFor(parseError(err).code)
    void queryClient.invalidateQueries({ queryKey: [SECURITY_STATE_QUERY_KEY] })
  },
  meta: { silent: 'the line under the button says why, and the password field stays' },
})
</script>

<template>
  <div v-if="shown || reason" class="grid gap-1" data-biometric-confirm>
    <Button
      v-if="shown"
      type="button"
      variant="outline"
      class="w-full gap-2"
      :disabled="props.disabled || confirm.isPending.value"
      :loading="confirm.isPending.value"
      @click="confirm.mutate()"
    >
      <Fingerprint class="size-4" />
      {{ t('biometric.confirm.button') }}
    </Button>
    <p v-if="reason" class="text-xs text-muted-foreground" role="status" data-biometric-confirm-reason>
      {{ t(`biometric.confirm.${reason}`) }}
    </p>
  </div>
</template>
