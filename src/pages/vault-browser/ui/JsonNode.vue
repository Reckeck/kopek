<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronRight, Lock } from 'lucide-vue-next'

import { copyText } from '@/shared/lib/clipboard'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { CHILD_PAGE, KIND_CLASS, LONG_STRING, MASK, childPath, entriesOf, isIsoTime, kindOf, relativeTime } from '../model/json'
import type { JsonValue } from '../model/json'

/**
 * One node of the read-only JSON tree: an object or array folds, a leaf is coloured by its type. Clicking a key picks
 * the node (its path is what «Copy path» copies); a text or number copies itself on click. A masked value is plain
 * text with a lock: nothing to reveal, nothing to copy.
 */
const props = defineProps<{ name: string | number | null; value: JsonValue; path: string; depth: number; picked: string }>()
const emit = defineEmits<{ pick: [path: string] }>()
const { t, locale } = useI18n()

const kind = computed(() => kindOf(props.value))
const folds = computed(() => kind.value === 'object' || kind.value === 'array')
const entries = computed(() => entriesOf(props.value))
const open = ref(props.depth < 3)
const shown = ref(CHILD_PAGE)
const whole = ref(false)

const text = computed(() => (typeof props.value === 'string' ? props.value : JSON.stringify(props.value)))
const long = computed(() => kind.value === 'string' && text.value.length > LONG_STRING)
const display = computed(() => {
  const cut = long.value && !whole.value ? `${text.value.slice(0, LONG_STRING)}…` : text.value
  return kind.value === 'string' ? `"${cut}"` : cut
})
const hint = computed(() =>
  kind.value === 'string' && isIsoTime(text.value) ? relativeTime(text.value, locale.value) : undefined,
)
const summary = computed(() => (kind.value === 'array' ? `[${entries.value.length}]` : `{${entries.value.length}}`))
const label = computed(() => (props.name === null ? t('vaultBrowser.root') : String(props.name)))

function pick() {
  emit('pick', props.path)
  if (folds.value) open.value = !open.value
}
</script>

<template>
  <div class="min-w-0" data-json-node :data-json-path="props.path">
    <div :class="cn('flex min-w-0 items-start gap-1 rounded-md', props.picked === props.path && 'bg-selected')">
      <Button
        variant="ghost"
        size="block"
        class="min-w-0 shrink-0 gap-1 px-1.5 py-0.5 font-mono text-xs text-foreground"
        :aria-expanded="folds ? open : undefined"
        :aria-pressed="props.picked === props.path"
        data-json-key
        @click="pick"
      >
        <component :is="open ? ChevronDown : ChevronRight" v-if="folds" class="size-3.5 shrink-0 text-muted-foreground" />
        <span v-else class="size-3.5 shrink-0" aria-hidden="true" />
        <span class="break-all">{{ label }}</span>
        <span v-if="folds" class="text-muted-foreground">{{ summary }}</span>
      </Button>
      <template v-if="!folds">
        <span
          v-if="kind === 'masked'"
          class="inline-flex min-w-0 select-none items-center gap-1 py-0.5 font-mono text-xs text-muted-foreground pointer-coarse:min-h-10"
          data-json-masked
        >
          <Lock class="size-3 shrink-0" aria-hidden="true" />{{ MASK }}
          <span class="sr-only">{{ t('vaultBrowser.masked') }}</span>
        </span>
        <span v-else-if="kind === 'null' || kind === 'boolean'" :class="cn('py-0.5 font-mono text-xs pointer-coarse:py-2.5', KIND_CLASS[kind])">
          {{ display }}
        </span>
        <Button
          v-else
          variant="ghost"
          size="block"
          :class="cn('min-w-0 px-1.5 py-0.5 font-mono text-xs break-all', KIND_CLASS[kind])"
          :title="hint"
          :aria-label="t('vaultBrowser.copyValue', { name: label })"
          data-json-value
          @click="copyText(text)"
        >
          {{ display }}
        </Button>
        <Button v-if="long" variant="link" size="sm" class="shrink-0" data-json-whole @click="whole = !whole">
          {{ whole ? t('vaultBrowser.showLess') : t('vaultBrowser.showAll') }}
        </Button>
      </template>
    </div>
    <div v-if="folds && open" class="ml-2 border-l border-border pl-2">
      <JsonNode
        v-for="[key, item] in entries.slice(0, shown)"
        :key="key"
        :name="key"
        :value="item"
        :path="childPath(props.path, key)"
        :depth="props.depth + 1"
        :picked="props.picked"
        @pick="(path: string) => emit('pick', path)"
      />
      <Button v-if="entries.length > shown" variant="outline" size="sm" class="mt-1" data-json-more @click="shown += CHILD_PAGE">
        {{ t('ui.showMore', { count: Math.min(CHILD_PAGE, entries.length - shown) }) }}
      </Button>
      <p v-if="entries.length === 0" class="px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{{ t('vaultBrowser.emptyValue') }}</p>
    </div>
  </div>
</template>
