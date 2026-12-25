<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, RefreshCw } from 'lucide-vue-next'

import { copyText } from '@/shared/lib/clipboard'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer'

import FileFacts from './FileFacts.vue'

/**
 * The card of the vault file on top of the page: the path with «copy», «Refresh», and the facts. `compact` (a phone):
 * one row with the path and «Details», the facts in a bottom sheet.
 */
const props = defineProps<{ overview: DevVaultOverview; compact: boolean; refreshing: boolean }>()
const emit = defineEmits<{ refresh: [] }>()
const { t } = useI18n()
const details = ref(false)
</script>

<template>
  <Card class="grid min-w-0 gap-4" data-vault-file>
    <div class="flex min-w-0 flex-wrap items-center gap-2">
      <code class="min-w-0 flex-1 basis-48 break-all font-mono text-xs sm:text-sm" data-vault-path-file>{{ props.overview.file.path }}</code>
      <div class="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="icon-sm" :aria-label="t('vaultBrowser.copyFilePath')" data-vault-copy-file @click="copyText(props.overview.file.path)">
          <Copy />
        </Button>
        <Button v-if="props.compact" variant="outline" size="sm" data-vault-details @click="details = true">
          {{ t('vaultBrowser.details') }}
        </Button>
        <Button variant="outline" size="sm" :loading="props.refreshing" data-vault-refresh @click="emit('refresh')">
          <RefreshCw />{{ t('vaultBrowser.refresh') }}
        </Button>
      </div>
    </div>
    <FileFacts v-if="!props.compact" :overview="props.overview" />
    <Drawer v-else v-model:open="details">
      <DrawerContent class="gap-3 px-4 pt-2 pb-5" data-vault-details-sheet>
        <DrawerTitle>{{ t('vaultBrowser.detailsTitle') }}</DrawerTitle>
        <FileFacts :overview="props.overview" />
      </DrawerContent>
    </Drawer>
  </Card>
</template>
