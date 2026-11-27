<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useVaultStore } from '@/shared/store/vault'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { useSandbox } from '../../model/use-sandbox'

/**
 * «Песочница» (board 397954): what it is, then «Открыть песочницу», «Сбросить пример» and «Выйти из песочницы».
 * Reset and leave work inside the sandbox; opening it locks the vault first.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const vault = useVaultStore()
const sandbox = useSandbox()
const done = () => (open.value = false)

/** The sandbox opens in place of the vault: the vault is locked first, then the demo opens on the dashboard. */
async function enter() {
  done()
  if (vault.encrypted) await vault.lock()
  sandbox.open.mutate()
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('settingsScreen.sandbox')" size="sheet" plain overlay="settings-sandbox">
    <div class="grid gap-3" data-settings-sandbox>
      <p class="text-sm text-muted-foreground">{{ t('settingsScreen.sandboxLead') }}</p>
      <Button size="lg" class="w-full" :disabled="vault.sandbox" :loading="sandbox.open.isPending.value" @click="enter">
        {{ t('settingsScreen.sandboxOpen') }}
      </Button>
      <Button
        variant="outline"
        size="lg"
        class="w-full"
        :disabled="!vault.sandbox"
        :loading="sandbox.reset.isPending.value"
        @click="sandbox.reset.mutate(undefined, { onSuccess: done })"
      >
        {{ t('settingsScreen.sandboxReset') }}
      </Button>
      <Button
        variant="ghost"
        size="lg"
        class="w-full"
        :disabled="!vault.sandbox"
        :loading="sandbox.exit.isPending.value"
        @click="sandbox.exit.mutate(undefined, { onSuccess: done })"
      >
        {{ t('settingsScreen.sandboxExit') }}
      </Button>
    </div>
  </Dialog>
</template>
