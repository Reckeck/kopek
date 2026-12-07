// The `control-height` rule itself: what it catches and what it leaves alone.
import { describe, expect, it } from 'vitest'

import { CONTROL_SIZE_RULES } from './rules/ui/rules-control-size.mjs'

const rule = CONTROL_SIZE_RULES.find((entry) => entry.id === 'control-height')
const hits = (source: string) => rule?.find(source).length ?? 0
const sfc = (script: string, template: string) =>
  `<script setup lang="ts">\n${script}\n</script>\n\n<template>\n${template}\n</template>\n`

describe('control-height', () => {
  it('catches a height class written on a control', () => {
    expect(hits(sfc('', '<Button class="h-9 px-3">Go</Button>'))).toBe(1)
    expect(hits(sfc('', '<Input class="w-full" />'))).toBe(0)
  })

  it('catches a class-string constant with a height used in :class of a control', () => {
    expect(hits(sfc("const CHIP = 'h-9 rounded-full px-4'", '<Button :class="CHIP">2026</Button>'))).toBe(1)
    expect(hits(sfc("const CHIP = 'h-9 rounded-full'", `<Button :class="[CHIP, on && 'bg-card']">2026</Button>`))).toBe(
      1,
    )
    expect(
      hits(
        sfc(
          "const CHIP = 'h-9 rounded-full'",
          `<Button\n  variant="outline"\n  :class="cn(CHIP, 'bg-card')"\n>2026</Button>`,
        ),
      ),
    ).toBe(1)
  })

  it('reads cn(), arrays and multi-line initializers', () => {
    expect(hits(sfc("const FIELD = cn(BASE, 'min-h-11 px-3')", '<Input :class="FIELD" />'))).toBe(1)
    expect(hits(sfc("const FIELD = ['rounded-md', 'py-2'].join(' ')", '<Input :class="FIELD" />'))).toBe(1)
    expect(hits(sfc("const FIELD = cn(\n  BASE,\n  'size-11 rounded-full',\n)", '<Button :class="FIELD" />'))).toBe(1)
  })

  it('follows a constant built from another one', () => {
    const script =
      // biome-ignore lint/suspicious/noTemplateCurlyInString: the Vue source under test holds a template string
      "const SIZE = 'h-11 flex-1'\nconst OUTLINE = 'border-strong bg-card'\nconst PHONE = `${SIZE} ${OUTLINE}`"
    expect(hits(sfc(script, '<Button :class="PHONE">More</Button>'))).toBe(1)
    expect(hits(sfc(script, '<Button :class="OUTLINE">More</Button>'))).toBe(0)
  })

  it('leaves a constant without a height alone', () => {
    expect(
      hits(
        sfc("const CHIP = 'rounded-full px-4 text-sm [&_svg]:size-4'", '<Button size="sm" :class="CHIP">2026</Button>'),
      ),
    ).toBe(0)
  })

  it('leaves non-control elements and content rows alone', () => {
    const script = "const CHIP = 'inline-flex h-8 items-center rounded-full'"
    expect(hits(sfc(script, '<span :class="CHIP">You</span>'))).toBe(0)
    expect(hits(sfc(script, '<Button variant="row" :class="CHIP">Row</Button>'))).toBe(0)
    expect(hits(sfc(script, '<Button size="block" :class="CHIP">Card</Button>'))).toBe(0)
    expect(hits(sfc("const ROW = 'h-auto py-2'", '<Button :class="ROW">Row</Button>'))).toBe(0)
    expect(
      hits(sfc("const ROW = ['h-auto w-full', 'py-2 text-left'].join(' ')", '<Button :class="ROW">Row</Button>')),
    ).toBe(0)
    expect(hits(sfc("const ROW = 'flex py-3'", `<Button :class="[ROW, 'h-auto justify-start']">Row</Button>`))).toBe(0)
    expect(hits(sfc("const ROW = 'min-h-13 border-b'", '<OptionPicker variant="row" :class="ROW" />'))).toBe(0)
    expect(hits(sfc("const ROW = 'min-h-13 border-b'", '<DateTimePicker :row-label="label" :class="ROW" />'))).toBe(0)
  })

  it('does not take a word inside a class string for the constant', () => {
    expect(hits(sfc("const CHIP = 'h-9'", `<Button :class="on && 'CHIP'">2026</Button>`))).toBe(0)
    expect(hits(sfc("const CHIP = 'h-9'", '<Button class="CHIP">2026</Button>'))).toBe(0)
  })
})
