<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

/**
 * Q61: why «Выключить основной счёт» did not go through — money still lies on the account itself. «Перевести» starts a
 * transfer from it to a sub-account (`move`); once «Основной» is zero the switch works.
 */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ move: [] }>()
const { t } = useI18n()
</script>

<template>
  <Dialog
    v-model:open="open"
    overlay="own-balance-hint"
    size="sm"
    :title="t('groupOnly.blockedTitle')"
    :description="t('groupOnly.blockedText')"
  >
    <template #footer>
      <Button data-own-balance-move @click="emit('move')">
        <ArrowLeftRight />
        {{ t('groupOnly.moveOut') }}
      </Button>
      <Button variant="outline" @click="open = false">{{ t('groupOnly.close') }}</Button>
    </template>
  </Dialog>
</template>
