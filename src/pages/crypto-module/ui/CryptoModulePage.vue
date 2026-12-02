<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bitcoin, ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { useCryptoModule, useCryptoModuleSwitch } from '@/shared/lib/crypto-module'
import { AreaExplain } from '@/shared/ui/area-explain'
import { Button } from '@/shared/ui/button'

/**
 * Where a crypto screen leads while the module is hidden (owner, Q17): below level 3 — what the module is and
 * «Повысить уровень ›» to the raise in Settings; at level 3 switched off — «Включить». Once it is on, back to `?from=`.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const module = useCryptoModule()
const toggle = useCryptoModuleSwitch()

const from = computed(() => (typeof route.query.from === 'string' && route.query.from.startsWith('/') ? route.query.from : null))
const raise = { name: 'settings', query: { section: 'modules', raise: '1' } }
/** The one element of the action: a button that turns the module on, or a link to the raise (as `SettingsRow`). */
const action = computed(() => (module.reachable.value ? { is: 'button', type: 'button' } : { is: RouterLink, to: raise }))
function onAction() {
  if (module.reachable.value) toggle.mutate(true)
}

watch(
  module.on,
  (on) => {
    if (on) void router.replace(from.value ?? { name: 'capital-crypto' })
  },
  { immediate: true },
)
</script>

<template>
  <AreaExplain
    :icon="Bitcoin"
    :known="module.known.value"
    :title="module.reachable.value ? t('cryptoModule.offTitle') : t('cryptoModule.title')"
    :description="module.reachable.value ? t('cryptoModule.offHint') : t('cryptoModule.hint')"
    :note="t('cryptoModule.wallets')"
    data-crypto-module
    data-tour="crypto-module"
  >
    <!-- One button: «Включить» at level 3, else a link to the raise in Settings. -->
    <Button as-child :disabled="toggle.isPending.value" @click="onAction">
      <component :is="action.is" v-bind="{ ...action, is: undefined }" data-crypto-module-action>
        {{ module.reachable.value ? t('cryptoModule.turnOn') : t('cryptoModule.raise') }}
        <ChevronRight v-if="!module.reachable.value" />
      </component>
    </Button>
  </AreaExplain>
</template>
