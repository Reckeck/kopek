<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { FormField } from '@/shared/ui/form-field'

import { pledgeCandidates } from '../lib/loan-terms'

/** «Под залог»: the property the loan is secured by, from the shared account picker (rule 14); none is fine. */
const props = defineProps<{ id: string }>()
const securedBy = defineModel<string>({ required: true })
const { t } = useI18n()
const tree = useStoreTree()
const properties = computed(() => pledgeCandidates(tree.data.value ?? []))
</script>

<template>
  <FormField :for="props.id" :label="t('loanTerms.pledge')" :hint="t('loanTerms.pledgeHint')" data-loan-pledge>
    <StoreNodeSelect
      :id="props.id"
      v-model="securedBy"
      :nodes="properties"
      flat
      class="w-full"
      :title="t('loanTerms.pledge')"
      :placeholder="t('loanTerms.noPledge')"
      :empty-label="t('loanTerms.noPledge')"
    />
  </FormField>
</template>
