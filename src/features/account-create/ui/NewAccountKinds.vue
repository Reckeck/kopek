<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { useAreas } from '@/shared/lib/areas'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'

import { PICKER_ROW } from '@/shared/ui/interactive'
import { kindShown, NEW_ACCOUNT_GROUPS, NEW_ACCOUNT_KINDS, type NewAccountKind, type NewAccountKindInfo } from '../lib/account-kinds'

/**
 * «Что это?» of «Новый счёт» (boards 388581, 1024267): the kinds under Деньги, Крипто, Имущество и долги, each a row
 * with a chevron. A kind whose flow is not built yet (the exchange key, a public address) stays in its place, muted.
 * `cashName` — the vault already has its one cash account: the row says so and opens it. `kinds` — only these are offered.
 */
const props = defineProps<{ cashName: string | null; kinds?: readonly NewAccountKind[] }>()
const emit = defineEmits<{ pick: [info: NewAccountKindInfo] }>()
const { t, te } = useI18n()

/** «Крипто» (a key, an address) is the crypto module's: shown only while it is on (owner, Q17). */
const crypto = useCryptoModule()
const groups = computed(() => NEW_ACCOUNT_GROUPS.filter((group) => (group !== 'crypto' || crypto.on.value) && kindsOf(group).length > 0))
/** «Имущество» is the property module's: its kind is offered while the module is on. */
const areas = useAreas()
const kindsOf = (group: string) =>
  NEW_ACCOUNT_KINDS.filter(
    (info) => info.group === group && kindShown(info, areas.on.value) && (!props.kinds || props.kinds.includes(info.id)),
  )
function hint(info: NewAccountKindInfo) {
  if (info.id === 'cash' && props.cashName) return t('newAccount.cashExists', { name: props.cashName })
  const key = `newAccount.kinds.${info.id}.hint`
  return te(key) ? t(key) : undefined
}
</script>

<template>
  <div class="grid gap-1" data-new-account-kinds>
    <section v-for="group in groups" :key="group" class="grid">
      <h3 class="pt-3 pb-1 text-xs font-medium text-muted-foreground">{{ t(`newAccount.groups.${group}`) }}</h3>
      <Button
        v-for="info in kindsOf(group)"
        :key="info.id"
        variant="row"
        size="block"
        :class="[PICKER_ROW, 'flex min-h-0 justify-start rounded-none border-b border-border py-0 last:border-b-0']"
        :disabled="!info.kind"
        :data-new-account-kind="info.id"
        @click="emit('pick', info)"
      >
        <ListRow class="min-w-0 flex-1 text-left" size="large" :title="t(`newAccount.kinds.${info.id}.title`)" :subtitle="hint(info)" :icon="info.icon" />
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </Button>
    </section>
  </div>
</template>
