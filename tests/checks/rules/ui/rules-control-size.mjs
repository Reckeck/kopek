// One size scale for every control (owner 08.12; `src/shared/ui/control-size`): `sm` 32, `default` 40, `lg` 48 px.
// A screen picks a `size`; it never sets a control's height or vertical padding by a class of its own.

/** The controls of the scale: fields, buttons, segmented switches and the ready pickers' triggers. */
const CONTROLS = [
  'Input',
  'Textarea',
  'Select',
  'Button',
  'Toggle',
  'ToggleGroup',
  'ToggleGroupItem',
  'MoneyInput',
  'AmountInput',
  'TimeInput',
  'StoreNodeSelect',
  'ComboStoreNodeSelect',
  'CategorySelect',
  'CurrencyPicker',
  'AccountRefPicker',
  'AssetInput',
  'AssetSelect',
  'DayOfMonthPicker',
  'DateTimePicker',
  'DateRangePicker',
  'ContactPicker',
  'OptionPicker',
]

const TAG = new RegExp(`<(${CONTROLS.join('|')})\\b((?:"[^"]*"|'[^']*'|[^>"'])*)>`, 'g')
const CLASS = /(?<![\w:-]):?class="([^"]*)"/g
/** `h-10`, `md:h-9`, `min-h-11`, `py-2`, `size-12` — a height (or the padding that makes one) set in place. */
const HEIGHT = /^(?:[a-z-]+:)*(?:h|min-h|py|size)-(?:\d[\d.]*|\[[^\]]+\])$/
/** The control's own classes; `[&_svg]:size-5` sizes a child, not the control. */
const setsHeight = (classes) => classes.split(/\s+/).some((token) => !token.startsWith('[') && HEIGHT.test(token))
/**
 * A button that is a content row or a card lays itself out (`size="block"`, `variant="row"`, `h-auto`): a list row,
 * a settings line, a pick-list item — not a control of the scale.
 */
const BLOCK = /(?<![\w:-])h-auto(?![\w-])/

function heightOverrides(text) {
  const found = []
  for (const tag of text.matchAll(TAG)) {
    const attrs = tag[2]
    if (tag[1] === 'Button' && /\b(?:size="block"|variant="row")/.test(attrs)) continue
    for (const cls of attrs.matchAll(CLASS)) {
      if (!setsHeight(cls[1])) continue
      if (tag[1] === 'Button' && BLOCK.test(cls[1])) continue
      found.push(Object.assign([tag[0]], { index: tag.index }))
      break
    }
  }
  return found
}

export const CONTROL_SIZE_RULES = [
  {
    id: 'control-height',
    vueOnly: true,
    // The controls themselves, and the entity pickers built from them, own their sizes.
    skip: (file) => /^src\/entities\/[^/]+\/ui\//.test(file),
    find: heightOverrides,
    say: 'a height / vertical padding class on a control (h-*, min-h-*, py-*, size-*) — pick size="sm|default|lg" (32 / 40 / 48 px, shared/ui/control-size)',
  },
]
