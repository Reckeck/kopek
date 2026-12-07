<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { StoreNodeSelect } from '@/entities/store'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import type { BankChoice } from '../lib/deposit-place'

/**
 * «Банк» of a deposit (owner 07.12): one of the vault's banks from the shared account picker, or «Новый банк» — its
 * name typed right in the field's place; «Выбрать из списка» brings the picker back. A vault without a bank starts
 * with the name.
 */
const props = defineProps<{ banks: StoreTreeNode[]; error?: string; id: string }>()
const bank = defineModel<BankChoice>({ required: true })
const { t } = useI18n()

function typeNew(close: () => void) {
  bank.value = { ...bank.value, fresh: true }
  close()
}
</script>

<template>
  <FormField :for="props.id" :label="t('depositPlace.bank')" required :error="props.error" data-deposit-bank>
    <div v-if="bank.fresh" class="flex items-center gap-2">
      <Input
        :id="props.id"
        v-model="bank.name"
        class="min-w-0 flex-1"
        autocomplete="off"
        :placeholder="t('depositPlace.newBankName')"
        :aria-invalid="Boolean(props.error) || undefined"
        data-deposit-bank-name
      />
      <Button v-if="props.banks.length" type="button" variant="outline" class="shrink-0" data-deposit-bank-list @click="bank.fresh = false">
        {{ t('depositPlace.fromList') }}
      </Button>
    </div>
    <StoreNodeSelect
      v-else
      :id="props.id"
      v-model="bank.bankId"
      :nodes="props.banks"
      :invalid="Boolean(props.error)"
      :placeholder="t('depositPlace.pickBank')"
      :title="t('depositPlace.bank')"
      class="w-full"
      data-deposit-bank-pick
    >
      <template #section="{ close }">
        <Button type="button" variant="ghost" class="mt-1 w-full justify-start gap-2 px-2" data-deposit-bank-new @click="typeNew(close)">
          <Plus class="size-4 shrink-0" />
          {{ t('depositPlace.newBank') }}
        </Button>
      </template>
    </StoreNodeSelect>
  </FormField>
</template>
