<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ShieldAlert } from 'lucide-vue-next'

import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Checkbox } from '@/shared/ui/checkbox'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useCryptoAddressConnect } from './model/use-crypto-address-connect'

/**
 * «Подключить адрес» (read-only): the network, the public address, a name and the day the history counts from. A seed
 * phrase or a private key has no place to go: a paste that looks like one is dropped and said so. Without the
 * one-time consent the button reads «Согласен, подключить» and carries the consent with it.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const state = useCryptoAddressConnect(open)
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="crypto-address-form"
    overlay="crypto-address"
    :title="t('cryptoTrack.connect.title')"
    :description="t('cryptoTrack.connect.kindNote')"
    :submit-label="state.needsConsent.value ? t('cryptoTrack.connect.agree') : t('cryptoTrack.connect.submit')"
    :pending="state.connect.isPending.value"
    @submit="state.submit"
  >
    <Alert v-if="state.needsConsent.value" data-crypto-consent>
      <AlertTitle>{{ t('cryptoTrack.connect.willHappen') }}</AlertTitle>
      <AlertDescription>
        {{ t('cryptoTrack.connect.consentNetwork') }} {{ t('cryptoTrack.connect.consentReadOnly') }}
      </AlertDescription>
    </Alert>

    <FormField for="crypto-network" :label="t('cryptoTrack.connect.network')" required :hint="t('cryptoTrack.connect.networkHint')">
      <OptionPicker
        id="crypto-network"
        v-model="state.chain.value"
        :title="t('cryptoTrack.connect.network')"
        :options="state.options"
        data-crypto-network-picker
      />
    </FormField>

    <FormField
      for="crypto-address"
      :label="t('cryptoTrack.connect.address')"
      required
      :error="state.errorOf('address')"
      :hint="t('cryptoTrack.connect.addressHint')"
    >
      <Input
        id="crypto-address"
        :key="state.addressKey.value"
        :model-value="state.address.value"
        class="font-mono"
        placeholder="0x…"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        data-crypto-address-input
        @update:model-value="(value) => state.setAddress(String(value))"
      />
    </FormField>

    <Alert v-if="state.refused.value" variant="destructive" data-crypto-secret-refused>
      <ShieldAlert />
      <AlertTitle>{{ t('cryptoTrack.connect.refusedTitle') }}</AlertTitle>
      <AlertDescription>{{ t('cryptoTrack.connect.refusedBody') }}</AlertDescription>
    </Alert>

    <FormField for="crypto-name" :label="t('cryptoTrack.connect.name')" required :error="state.errorOf('name')" :hint="t('cryptoTrack.connect.nameHint')">
      <Input id="crypto-name" v-model="state.name.value" data-crypto-name-input />
    </FormField>

    <div class="flex items-center justify-between gap-3">
      <Label for="crypto-whole-history" class="text-base font-medium">{{ t('cryptoTrack.connect.wholeHistory') }}</Label>
      <Checkbox id="crypto-whole-history" v-model="state.wholeHistory.value" />
    </div>
    <p class="-mt-2 text-xs text-muted-foreground">
      {{
        state.wholeHistory.value
          ? t('cryptoTrack.connect.wholeNote')
          : t('cryptoTrack.connect.fromNote', { date: state.startDate.value })
      }}
    </p>
    <FormField
      v-if="!state.wholeHistory.value"
      for="crypto-start"
      :label="t('cryptoTrack.connect.startDate')"
      required
      :error="state.form.error('start')"
      :hint="t('cryptoTrack.connect.startDateHint')"
    >
      <Input id="crypto-start" v-model="state.startDate.value" type="date" />
    </FormField>

    <p v-if="state.serverError.value?.field === 'other'" class="text-sm text-destructive" role="alert">
      {{ state.serverError.value.message }}
    </p>
  </FormDialog>
</template>
