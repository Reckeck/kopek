/** Country packs, own templates and settings of documents in the mock (T143): `crates/household/src/document_packs.rs`. */

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { fail, uuid } from '../planning/state'

const pack = (
  id: string,
  set: RequisiteSet,
  languages: string[],
  currency: string,
  stamp: boolean,
  signature: SignatureLine = 'required',
): DocumentPack => ({
  id,
  set,
  version: 1,
  checked_on: '2026-11-01',
  languages,
  currency,
  paper: id === 'int' ? 'letter' : 'a4',
  stamp,
  signature,
  required: [
    { kinds: ['invoice', 'act', 'contract'], party: 'issuer', field: 'tax_id', why: 'documents.why.tax_id' },
    { kinds: ['invoice', 'act', 'contract'], party: 'client', field: 'tax_id', why: 'documents.why.tax_id' },
  ],
})

export const mockPacks: DocumentPack[] = [
  pack('ru', 'ru', ['ru'], 'rub', true),
  pack('kz', 'kz', ['kk', 'ru'], 'kzt', true),
  pack('by', 'by', ['ru'], 'byn', true),
  pack('ge', 'ge', ['ka', 'en'], 'gel', false),
  pack('rs', 'rs', ['sr'], 'rsd', false),
  pack('eu', 'eu', ['en'], 'eur', false, 'hidden_by_default'),
  pack('int', 'other', ['en'], 'usd', false, 'hidden_by_default'),
]

const ORDER: BlockKind[] = ['header', 'parties', 'lines', 'totals', 'terms', 'signatures', 'footer']

export function mockPackBlocks(packId: string, kind: DocumentKind): TemplateBlock[] {
  const found = mockPacks.find((entry) => entry.id === packId) ?? fail(`no pack ${packId}`)
  return ORDER.filter((block) => kind !== 'contract' || (block !== 'lines' && block !== 'totals')).map((block) => ({
    kind: block,
    hidden: block === 'signatures' && found.signature === 'hidden_by_default' && kind === 'invoice',
    text: '',
  }))
}

export const mockTemplates: DocumentTemplate[] = []

export const mockDocumentSettings: DocumentSettings = {
  series: [],
  signing: {
    stamp: true,
    signer: { full_name: 'Орлов Михаил Андреевич', title: 'ИП', basis: '', short_name: '' },
    second_signer_on: false,
    second_signer: { full_name: '', title: '', basis: '', short_name: '' },
  },
}

const findTemplate = (id: string) =>
  mockTemplates.find((entry) => entry.id === id && !entry.archived) ?? fail(`template ${id}`, 'NOT_FOUND')

function saveVersion(template: DocumentTemplate, blocks: TemplateBlock[]): DocumentTemplate {
  const latest = template.versions.at(-1)
  if (latest && JSON.stringify(latest.blocks) === JSON.stringify(blocks)) return template
  template.versions.push({
    version: Math.max(0, ...template.versions.map((entry) => entry.version)) + 1,
    blocks,
    created_at: new Date().toISOString(),
  })
  return template
}

const blankCompany = (country: string): CompanyRequisites => ({
  country,
  tax_id: '',
  kpp: '',
  registration_number: '',
  legal_address: '',
  bank: {
    bank_name: '',
    account: '',
    bic: '',
    correspondent_account: '',
    iban: '',
    swift: '',
    beneficiary_code: '',
    correspondent_bank: '',
  },
  signer: '',
  basis: '',
})

/** `lookup_requisites` (T150) offline: one known ИНН and one VAT ID; `0000000000` plays «нет сети». */
function mockLookup(input: LookupRequisitesInput): RequisitesFound {
  const number = input.number.replace(/\s/g, '').toUpperCase()
  if (number === '0000000000') throw { code: 'NETWORK', message: 'offline' }
  if (input.source === 'egrul' && number === '7707083893')
    return {
      source: 'egrul',
      name: 'ПАО СБЕРБАНК',
      closed: false,
      requisites: {
        ...blankCompany('RU'),
        tax_id: number,
        kpp: '773601001',
        registration_number: '1027700132195',
        legal_address: 'Г.Москва',
        signer: 'Греф Герман Оскарович',
        basis: 'президент, председатель правления',
      },
    }
  if (input.source === 'vies' && number === 'NL004495445B01')
    return {
      source: 'vies',
      name: 'OPENJONGERENVERENIGING DE KOORNBEURS',
      closed: false,
      requisites: { ...blankCompany('NL'), tax_id: number, legal_address: 'VOLDERSGRACHT 00001, 2611ET DELFT' },
    }
  throw { code: 'MISSING', message: 'the registry has no such number' }
}

export const documentPackCommands: MockCommands = {
  lookup_requisites: ({ args }) => resolve(mockLookup(args?.input as LookupRequisitesInput)),
  list_document_packs: () => resolve(mockPacks),
  list_document_templates: () => resolve(mockTemplates.filter((entry) => !entry.archived)),
  duplicate_pack_template: ({ args }) => {
    const name = String(args?.name ?? '').trim()
    if (!name) fail('a template has a name')
    const kind = args?.kind as DocumentKind
    const packId = String(args?.pack)
    const now = new Date().toISOString()
    const template: DocumentTemplate = {
      id: uuid(),
      name,
      kind,
      pack: packId,
      base: { id: `${packId}/${kind}`, version: 1 },
      versions: [{ version: 1, blocks: mockPackBlocks(packId, kind), created_at: now }],
      archived: false,
      created_at: now,
    }
    mockTemplates.push(template)
    return resolve(template)
  },
  save_template_version: ({ args }) =>
    resolve(saveVersion(findTemplate(String(args?.id)), args?.blocks as TemplateBlock[])),
  reset_template_block: ({ args }) => {
    const template = findTemplate(String(args?.id))
    const original = mockPackBlocks(template.pack, template.kind).find((block) => block.kind === args?.block)
    if (!original) return fail('the country template has no such block')
    const blocks = (template.versions.at(-1)?.blocks ?? []).map((block) =>
      block.kind === original.kind ? original : block,
    )
    return resolve(saveVersion(template, blocks))
  },
  get_document_settings: () => resolve(mockDocumentSettings),
  set_document_settings: ({ args }) => {
    Object.assign(mockDocumentSettings, args?.settings as DocumentSettings)
    return resolve(mockDocumentSettings)
  },
}
