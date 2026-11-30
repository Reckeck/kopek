<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Archive } from 'lucide-vue-next'

import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

import { useStoreRestore } from '../model/use-store-edit'

/** Q132: an archived account's page (a sub-account's too) says so at the top and brings it back. */
const props = defineProps<{ storeId: string }>()
const { t } = useI18n()
const restore = useStoreRestore()
</script>

<template>
  <Alert variant="muted" data-account-archived>
    <Archive aria-hidden="true" />
    <AlertTitle>{{ t('accountArchived.title') }}</AlertTitle>
    <AlertDescription class="grid gap-3">
      <span>{{ t('accountArchived.body') }}</span>
      <Button
        type="button"
        variant="outline"
        class="justify-self-start"
        :disabled="restore.isPending.value"
        data-account-restore
        @click="restore.mutate(props.storeId)"
      >
        {{ t('accountArchived.restore') }}
      </Button>
    </AlertDescription>
  </Alert>
</template>
