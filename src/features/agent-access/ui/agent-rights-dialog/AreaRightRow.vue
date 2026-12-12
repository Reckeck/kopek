<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ACCESS_LEVELS, EXPLAINED_AREAS, SENSITIVE_AREAS } from '@/entities/agent'
import { PropertyInfo } from '@/shared/ui/property-info'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

/** One area of the rights editor: its name (a note when it is sensitive, an ⓘ when it is not obvious) and the level. */
const props = defineProps<{ area: AgentArea }>()
const level = defineModel<AccessLevel>({ required: true })
const { t } = useI18n()
const labelId = `agent-area-${props.area}`

function pick(value: unknown) {
  if (typeof value === 'string' && (ACCESS_LEVELS as readonly string[]).includes(value)) level.value = value as AccessLevel
}
</script>

<template>
  <div class="grid gap-2 py-3 md:flex md:items-center md:justify-between md:gap-4" :data-agent-area="props.area">
    <div class="grid min-w-0 gap-0.5">
      <PropertyInfo
        v-if="EXPLAINED_AREAS.has(props.area)"
        :id="labelId"
        :label="t(`agentArea.${props.area}`)"
        :info="t(`agents.rights.info.${props.area}`)"
      />
      <span v-else :id="labelId" class="text-sm font-medium">{{ t(`agentArea.${props.area}`) }}</span>
      <p v-if="SENSITIVE_AREAS.has(props.area)" class="text-xs text-muted-foreground">{{ t(`agents.rights.sensitive.${props.area}`) }}</p>
    </div>
    <ToggleGroup
      type="single"
      variant="segmented"
      :spacing="1"
      class="grid w-full shrink-0 grid-cols-3 md:w-[22rem]"
      :aria-labelledby="labelId"
      :model-value="level"
      @update:model-value="pick"
    >
      <ToggleGroupItem v-for="choice in ACCESS_LEVELS" :key="choice" :value="choice" class="min-w-0 px-2" :data-agent-level="choice">
        {{ t(`agents.level.${choice}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
  </div>
</template>
