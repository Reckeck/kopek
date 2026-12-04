// Rules for markup that overflows, hides actions from a finger, or drifts
// from the shared scale (rules 15-17, references/stable-layout.md).
import { classAttrs, openTags } from './lib.mjs'

/** Sum of the fixed tracks of a `grid-cols-[…]` template, in rem. */
function fixedTracksRem(template) {
  let rem = 0
  for (const track of template.split('_')) {
    const value = track.match(/^(\d+(?:\.\d+)?)(rem|px)$/)
    if (value) rem += value[2] === 'rem' ? Number(value[1]) : Number(value[1]) / 16
  }
  return rem
}

/** Regions where buttons sit side by side as one group: ButtonRow, a `#footer` slot, Dialog/Sheet footers. */
const BUTTON_GROUPS = [
  /<ButtonRow\b[\s\S]*?<\/ButtonRow>/g,
  /<template #footer(?:-start)?>[\s\S]*?<\/template>/g,
  /<(DialogFooter|SheetFooter)\b[\s\S]*?<\/\1>/g,
]

/** A text `ghost` Button inside a button group (icon-only ones are fine). */
function ghostInGroup(text) {
  const found = []
  for (const group of BUTTON_GROUPS) {
    for (const region of text.matchAll(group)) {
      for (const tag of region[0].matchAll(/<Button\b[^>]*\bvariant="ghost"[^>]*>/gs)) {
        if (/\bsize="icon/.test(tag[0])) continue
        found.push(Object.assign([tag[0]], { index: region.index + tag.index }))
      }
    }
  }
  return found
}

/**
 * Q112: own icon circles that stay, each with the reason; every other `grid size-N place-items-center rounded-full
 * bg-muted` is an IconBadge (`sm` 8/4, `row` 9/4.5, `md` 10/5, `lg` 12/6).
 */
const ICON_CIRCLE_ALLOW = new Map([
  ['src/entities/category/ui/category-select/CategoryPickRow.vue', 'a 32 px circle with a 20 px glyph — no IconBadge step'],
  ['src/features/contact-select/ui/ContactPickRow.vue', 'a 32 px circle with an 18 px glyph beside initials — no IconBadge step'],
  ['src/features/category-edit/ui/icon-dialog/CategoryIconDialog.vue', 'a 36 px circle with a 20 px glyph — no IconBadge step'],
  ['src/pages/app-shell/ui/command-palette/PaletteRow.vue', 'the glyph wears the entity colour through iconStyle, not a tinted circle'],
  ['src/pages/categories/ui/CategoryTableRow.vue', 'nested rows use a 28/14 px circle — no IconBadge step'],
  ['src/widgets/recent-vaults/RecentVaults.vue', 'the unlock mark: destructive tone and 48→64 px by breakpoint'],
  ['src/features/transaction-filter/ui/filter-pickers/FilterCategory.vue', 'Q111 owns the file now — make it an IconBadge md after'],
])

export const MARKUP_RULES = [
  {
    // Scroll edges fade where content continues (Scroller); a raw overflow box scrolls without it.
    id: 'raw-scroll',
    vueOnly: true,
    primitives: true,
    skip: (file) => file.startsWith('src/shared/ui/scroller/') || file.startsWith('src/shared/ui/scroll-area/'),
    find: (text) => [...text.matchAll(/\boverflow-(?:[xy]-)?(?:auto|scroll)\b/g)],
    say: 'a raw overflow-auto/scroll box — use Scroller from @/shared/ui/scroller (edge fade, stable gutter)',
  },
  {
    // Q112: a native <select> is neither the project's picker nor a bottom sheet on a phone.
    id: 'raw-select',
    vueOnly: true,
    find: (text) => [...text.matchAll(/<select\b/g)],
    say: '<select> by hand — use the project picker (OptionPicker, StoreNodeSelect, CategorySelect, CurrencyPicker, PickerSheet)',
  },
  {
    // Q112: a number formatted in a component skips the locale, currency and precision rules of shared/lib/format.
    id: 'number-format',
    vueOnly: true,
    find: (text) => [...text.matchAll(/\.toLocaleString\(|\bIntl\.NumberFormat\b/g)],
    say: 'toLocaleString / Intl.NumberFormat in a component — draw <Money> / <PnlText>, or use formatMoney/formatPct/formatQuantity',
  },
  {
    id: 'hand-icon-badge',
    vueOnly: true,
    skip: (file) => ICON_CIRCLE_ALLOW.has(file),
    find: (text) =>
      classAttrs(text).filter(
        (match) =>
          /(?<![\w:-])rounded-full\b/.test(match[1]) &&
          /(?<![\w:-])bg-muted(?![\w/-])/.test(match[1]) &&
          /(?<![\w:-])place-items-center\b/.test(match[1]) &&
          /(?<![\w:-])size-(?:8|9|10|12)\b/.test(match[1]),
      ),
    say: 'an icon circle by hand — use IconBadge (size sm/row/md/lg, tone, color)',
  },
  {
    // Owner, 28.11: a ghost text button among filled/outlined neighbours reads as a stray label.
    id: 'ghost-in-button-group',
    vueOnly: true,
    find: ghostInGroup,
    say: 'a ghost text button in a button group — make it outline (a delete: variant="destructive" — soft red fill + trash icon)',
  },
  {
    // WebKitGTK (the Linux window) recomputes every blur layer per frame; on lists it froze the app.
    id: 'backdrop-blur',
    primitives: true,
    find: (text) => [...text.matchAll(/\bbackdrop-(?:blur|filter)\b/g)],
    say: 'backdrop blur — WebKitGTK stalls on it; use an opaque bg-card / bg-popover',
  },
  {
    // Owner, 2026-12-04: one hover + keyboard-focus look for everything clickable, defined once in shared/ui/interactive.
    id: 'interactive-states',
    vueOnly: false,
    skip: (file) => /\.(?:test|spec)\.ts$/.test(file),
    find: (text) => [
      ...text.matchAll(/(?<![\w-])(?:pointer-fine:)?hover:bg-|(?<![\w-])focus-visible:(?:ring|bg-)/g),
    ],
    say: 'a hand-made hover / focus recipe (hover:bg-*, focus-visible:ring*, focus-visible:bg-*) — use <Interactive kind="row|card|text|overlay"> or interactiveVariants()',
  },
  {
    id: 'hover-only',
    primitives: true,
    vueOnly: true,
    find: (text) =>
      classAttrs(text).filter(
        (match) =>
          /(?<![\w:-])opacity-0\b/.test(match[1]) && /(?<![\w-])(?:group-hover(?:\/\w+)?|hover):opacity-100\b/.test(match[1]),
      ),
    say: 'revealed only on hover — a finger never sees it; prefix with pointer-fine: (pointer-fine:opacity-0 …)',
  },
  {
    id: 'layout-transition',
    primitives: true,
    find: (text) => [...text.matchAll(/\btransition-\[[^\]]*\b(?:width|height|left|right|top|bottom|margin|padding|inset)\b/g)],
    say: 'a transition on a layout property relays the page every frame — animate transform or opacity',
  },
  {
    id: 'grid-fixed-track',
    vueOnly: true,
    find: (text) =>
      [...text.matchAll(/(?<![\w:-])grid-cols-\[([^\]]+)\]/g)].filter((match) => fixedTracksRem(match[1]) >= 14),
    say: 'fixed grid tracks of 14rem+ without a breakpoint overflow a phone — stack below @xl: / @mid: / md:',
  },
  {
    id: 'arbitrary-size',
    vueOnly: true,
    find: (text) => [
      ...text.matchAll(/(?<![\w:-])text-\[\d+(?:\.\d+)?px\]/g),
      ...text.matchAll(/(?<![\w:-])-?(?:m|p)[trblxy]?-\[[\d.]+(?:rem|px)\]/g),
      ...text.matchAll(/(?<![\w:-])inset(?:-[xy])?-\[[\d.]+(?:rem|px)\]/g),
    ],
    say: 'an arbitrary size — use the scale (text-2xs, spacing steps) or a shared component',
  },
  {
    id: 'z-scale',
    vueOnly: true,
    find: (text) => [...text.matchAll(/(?<![\w:-])z-(?:\[\d+\]|20|30|40|50)\b/g)],
    say: 'an ad-hoc z-index — use the scale: z-sticky (10), z-banner (40), z-overlay (50, dialogs and popovers)',
  },
  {
    id: 'raw-input',
    vueOnly: true,
    find: (text) => [...text.matchAll(/<(?:input|select|textarea)\b(?![^>]*\btype="(?:checkbox|radio|hidden|file)")/g)],
    say: 'a native field — use Input / Textarea / Select from shared/ui (focus ring, sizes, invalid state)',
  },
  {
    id: 'focus-ring',
    vueOnly: true,
    find: (text) =>
      classAttrs(text).filter(
        (match) => /(?<![\w:-])outline-none\b/.test(match[1]) && !/focus-(?:visible|within):/.test(match[1]),
      ),
    say: 'outline-none without a focus-visible / focus-within ring — keyboard focus becomes invisible',
  },
  {
    id: 'number-input',
    vueOnly: true,
    find: (text) => [...text.matchAll(/\btype="number"/g)],
    say: 'type="number" changes on the mouse wheel and brings the wrong phone keyboard — type="text" + inputmode',
  },
  {
    id: 'icon-button-size',
    vueOnly: true,
    find: (text) =>
      openTags(text, 'Button').filter(
        (match) =>
          /\bsize="icon[^"]*"/.test(match[0]) && /\bclass="[^"]*(?<![\w:-])(?:size|h|w)-\d/.test(match[0]),
      ),
    say: 'an icon button resized by class — pick the size variant (icon, icon-sm, icon-xs)',
  },
  {
    id: 'back-layer',
    vueOnly: true,
    find: (text) => {
      if (/pushBackLayer|DialogContent|DrawerContent|SheetContent|PopoverContent|DialogRoot/.test(text)) return []
      return classAttrs(text).filter(
        (match) => /(?:^|\s)fixed(?:\s|$)/.test(match[1]) && /(?:^|\s)(?:inset-0|z-50|z-overlay)(?:\s|$)/.test(match[1]),
      )
    },
    say: 'an overlay of its own that Back does not close — register it with pushBackLayer (shared/lib/back-stack)',
  },
  {
    // A packed line hides a file's real size from the file-size rule.
    id: 'long-line',
    primitives: true,
    // Generated by ts-rs (mise run gen-types): its doc comments are the Rust ones.
    skip: (file) => file.endsWith('.gen.d.ts'),
    find: (text) => [...text.matchAll(/^.{181,}$/gm)],
    say: 'a line over 180 characters — wrap it; long lines dodge the file-size limit',
  },
]
