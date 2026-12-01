/**
 * НПД and УСН «Доходы минус расходы» boards in the mock (`crates/reports/src/taxes/npd.rs`, `usn_expense.rs`). The mock
 * knows no payer kind or expense standing: every income is from an individual and no expense is counted.
 */

type Income = { date: string; amount: number }

const percentOf = (rate: string, base: number) => Math.round(base * Number(rate)) / 100

export function npdBoard(year: number, values: TaxYear, incomes: Income[]): NpdBoard {
  const ofYear = incomes.filter((item) => item.date.startsWith(String(year)))
  const months: NpdMonth[] = []
  for (let month = 12; month >= 1; month -= 1) {
    const income = ofYear
      .filter((item) => Number(item.date.slice(5, 7)) === month)
      .reduce((sum, item) => sum + item.amount, 0)
    if (!income) continue
    const tax = percentOf(values.npd_individual_rate, income)
    const dueYear = month === 12 ? year + 1 : year
    const dueMonth = month === 12 ? 1 : month + 1
    months.push({
      month,
      from_individuals: String(income),
      individuals_tax: String(tax),
      from_companies: '0',
      companies_tax: '0',
      income: String(income),
      tax: String(tax),
      due_date: `${dueYear}-${String(dueMonth).padStart(2, '0')}-${String(values.npd_due_day).padStart(2, '0')}`,
      paid: '0',
    })
  }
  return {
    year,
    individual_rate: values.npd_individual_rate,
    company_rate: values.npd_company_rate,
    months,
    year_income: String(ofYear.reduce((sum, item) => sum + item.amount, 0)),
    limit: values.npd_income_limit,
  }
}

export function usnExpenseBoard(year: number, values: TaxYear, incomes: Income[]): UsnExpenseBoard {
  const income = incomes
    .filter((item) => item.date.startsWith(String(year)))
    .reduce((sum, item) => sum + item.amount, 0)
  const tax = percentOf(values.usn_expense_rate, income)
  const minimum = percentOf(values.usn_minimum_rate, income)
  const none = { count: 0, amount: '0' }
  return {
    year,
    rate: values.usn_expense_rate,
    income: String(income),
    accepted: none,
    no_document: none,
    not_listed: none,
    base: String(income),
    tax: String(tax),
    minimum: String(minimum),
    payable: String(Math.max(tax, minimum)),
    document_saving: '0',
  }
}
