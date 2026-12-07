<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Vault } from 'lucide-vue-next'

import { AttachToBankDialog } from '@/features/subaccount-create'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

/**
 * «Перенести в банк» on the page of a «вклад» kept as an account of its own (owner 07.12 «Переноси»): under a bank
 * it gets its type, so «Проценты» and «Условия» appear. A vault without such accounts never shows it.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <Alert variant="muted" data-attach-to-bank data-tour="attach-to-bank">
    <Vault aria-hidden="true" />
    <AlertTitle>{{ t('attachToBank.noticeTitle') }}</AlertTitle>
    <AlertDescription class="grid gap-3">
      <span>{{ t('attachToBank.noticeBody') }}</span>
      <Button type="button" variant="outline" class="justify-self-start" data-attach-to-bank-open @click="open = true">
        {{ t('attachToBank.open') }}
      </Button>
    </AlertDescription>
    <AttachToBankDialog v-model:open="open" :store="props.store" />
  </Alert>
</template>
