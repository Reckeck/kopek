<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import type { AccountGroup } from '../../lib/group-accounts'
import AccountRow from '../AccountRow.vue'
import CardHead from './CardHead.vue'
import CryptoGroupRow from './CryptoGroupRow.vue'
import GroupHead from './GroupHead.vue'

/**
 * «Счета» of «Капитал» (boards 441287, 441799): «Добавить ›» opens «Новый счёт»; then each group under its name and
 * sum, its accounts as rows (`add` asks the owner for the dialog). The crypto group is one row that opens «Крипто»
 * while the crypto module shows; without it the crypto wallets are ordinary account rows (owner, Q17).
 */
const props = defineProps<{ groups: AccountGroup[]; positions: number; cryptoModule: boolean; currency?: string }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="wealth-table" data-capital-accounts>
    <CardHead :title="t('capitalScreen.accounts')">
      <template #action>
        <Button variant="ghost" size="sm" class="-mr-2 shrink-0 gap-0.5 text-sm text-muted-foreground" data-card-action @click="emit('add')">
          {{ t('capitalScreen.add') }}<ChevronRight />
        </Button>
      </template>
    </CardHead>
    <section v-for="(group, index) in props.groups" :key="group.key" :data-account-group="group.key">
      <GroupHead :title="t(`accountsScreen.group.${group.key}`)" :total="group.total" :currency="props.currency" :first="index === 0" />
      <div class="divide-y divide-border">
        <CryptoGroupRow
          v-if="group.key === 'crypto' && props.cryptoModule"
          :nodes="group.nodes"
          :total="group.total"
          :positions="props.positions"
          :currency="props.currency"
        />
        <template v-else>
          <AccountRow v-for="node in group.nodes" :key="node.store.id" :node="node" :currency="props.currency" />
        </template>
      </div>
    </section>
  </Card>
</template>
