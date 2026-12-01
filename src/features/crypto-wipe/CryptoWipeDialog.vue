<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDateTime } from '@/shared/lib/format'
import { useFormValidation } from '@/shared/lib/form'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { typedWordMatches } from './lib/typed-word'
import { useCryptoWipe } from './model/use-crypto-wipe'

/**
 * «Стереть крипто-модуль?»: what goes, in numbers, what stays, and the word that has to be typed. The vault copies
 * itself and checks the copy opens before it removes anything. A wipe cannot be taken back, so the button stays
 * active and says what is wrong under the field (rule 13); the translated word is not what travels.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { preview, wipe } = useCryptoWipe(() => open.value)

const typed = ref('')
const word = computed(() => t('cryptoTrack.wipe.word'))
watch(open, (isOpen) => {
  if (isOpen) typed.value = ''
})
const form = useFormValidation(
  () => ({ word: typedWordMatches(typed.value, word.value) ? null : t('cryptoTrack.wipe.wordError', { word: word.value }) }),
  { resetOn: open },
)
const counts = computed(() => preview.data.value?.counts)
const rows = computed(() =>
  counts.value
    ? [
        ['cryptoTrack.wipe.rowAccounts', counts.value.accounts],
        ['cryptoTrack.wipe.rowEvents', counts.value.events],
        ['cryptoTrack.wipe.rowTokens', counts.value.tokens],
        ['cryptoTrack.wipe.rowWallets', preview.data.value?.wallets.length ?? 0],
      ]
    : [],
)
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="crypto-wipe-form"
    overlay="crypto-wipe"
    :title="t('cryptoTrack.wipe.askTitle')"
    :description="t('cryptoTrack.wipe.askLead')"
    :submit-label="t('cryptoTrack.wipe.confirmAction')"
    :pending="wipe.isPending.value"
    with-cancel
    @submit="form.submit(() => wipe.mutate(undefined, { onSuccess: () => (open = false) }), $event)"
  >
    <p v-if="preview.data.value?.empty" class="text-sm text-muted-foreground" data-crypto-wipe-empty>{{ t('cryptoTrack.wipe.empty') }}</p>
    <dl v-if="preview.data.value" class="grid grid-cols-2 gap-x-4 gap-y-1 text-sm" data-crypto-wipe-counts>
      <template v-for="[label, count] in rows" :key="label">
        <dt class="text-muted-foreground">{{ t(String(label)) }}</dt>
        <dd class="text-right tabular-nums">{{ count }}</dd>
      </template>
      <dt class="text-muted-foreground">{{ t('cryptoTrack.wipe.rowCapital') }}</dt>
      <dd class="text-right">
        <Money :amount="preview.data.value.value_delta" :currency="preview.data.value.base_currency" colored />
      </dd>
    </dl>

    <ul v-if="preview.data.value" class="flex flex-col gap-1 text-sm text-muted-foreground">
      <li>{{ t('cryptoTrack.wipe.walletsStay') }}</li>
      <li>
        {{ preview.data.value.backup_at ? t('cryptoTrack.wipe.backupAt', { date: formatDateTime(preview.data.value.backup_at) }) : t('cryptoTrack.wipe.backupNone') }}
        · {{ t('cryptoTrack.wipe.backupFirst') }}
      </li>
      <li v-if="preview.data.value.device_secrets">{{ t('cryptoTrack.wipe.secretsGo') }}</li>
      <li>{{ t('cryptoTrack.wipe.biometricGoes') }}</li>
    </ul>

    <Alert variant="destructive">
      <TriangleAlert />
      <AlertTitle>{{ t('cryptoTrack.wipe.noUndoTitle') }}</AlertTitle>
      <AlertDescription>{{ t('cryptoTrack.wipe.noUndoBody') }}</AlertDescription>
    </Alert>

    <FormField for="crypto-wipe-word" :label="t('cryptoTrack.wipe.wordLabel', { word })" required :error="form.error('word')">
      <Input
        id="crypto-wipe-word"
        v-model="typed"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        :placeholder="word"
        :aria-invalid="Boolean(form.error('word'))"
        data-crypto-wipe-word
      />
    </FormField>
  </FormDialog>
</template>
