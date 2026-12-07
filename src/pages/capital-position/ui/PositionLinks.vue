<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Link2, ListFilter } from 'lucide-vue-next'

import { useStoreTree } from '@/shared/api/queries'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Button } from '@/shared/ui/button'

/**
 * «Операции позиции» and «Адрес Ledger» (board 1018485): the operations list narrowed to this protocol, network and
 * account, and the account that holds the position. The account link shows once a wallet shows that account.
 */
const props = defineProps<{ position: CryptoPositionView }>()
const { t } = useI18n()
const tree = useStoreTree()

const operations = computed(() => ({
  name: 'money-operations',
  query: { view: 'crypto', protocol: props.position.protocol, chain: props.position.chain, account: props.position.account_id },
}))
const store = computed(() => {
  const id = props.position.store_id
  return id ? (flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === id)?.store ?? null) : null
})
const wallet = computed(() => (store.value ? { name: 'wallet', params: { id: store.value.id } } : null))
</script>

<template>
  <div class="flex flex-wrap gap-2" data-position-links>
    <Button as-child variant="chip" size="sm" class="px-3 text-sm">
      <RouterLink :to="operations" data-position-operations><ListFilter />{{ t('positionScreen.operations') }}</RouterLink>
    </Button>
    <Button v-if="store && wallet" as-child variant="chip" size="sm" class="px-3 text-sm">
      <RouterLink :to="wallet" :data-entity="pageEntityKey(wallet)" data-position-account>
        <Link2 />{{ t('positionScreen.address', { name: store.name }) }}
      </RouterLink>
    </Button>
  </div>
</template>
