//! Taxes and reporting (redesign v3.5, ADR 07): the DTOs of «Налоги и отчётность».

use serde::{Deserialize, Serialize};

use kopek_model::{PersonalTaxes, Requisites, TaxRegime, TaxReserve, TaxSettings, TaxYear};

/// The tax object and one year's values as the settings show them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxSettingsView {
    pub settings: TaxSettings,
    pub year: i32,
    /// The year's values: the user's, else the built-in ones.
    pub values: TaxYear,
}

/// One year's values; `confirm` stamps them as checked today, as the user's own.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxYearInput {
    pub year: i32,
    pub values: TaxYear,
    #[serde(default)]
    pub confirm: bool,
}

/// A change of «Налоги и отчётность»: only the given parts change.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UpdateTaxSettingsInput {
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub enabled: Option<bool>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub regime: Option<TaxRegime>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub reserve: Option<TaxReserve>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub remind: Option<bool>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub personal: Option<PersonalTaxes>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub requisites: Option<Requisites>,
    /// «Остаток вычета НПД» before the first self-employed income (10 000 ₽ at most).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub npd_deduction_left: Option<kopek_base::Amount>,
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub year: Option<TaxYearInput>,
}

/// Activity income not sorted yet («Это доход от деятельности?»): counted in the estimate meanwhile (ADR 07).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UnsortedIncome {
    pub count: u32,
    pub amount: kopek_base::Amount,
}

/// «Налоги» of a year: the regime's estimate.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxBoardView {
    pub year: i32,
    pub regime: kopek_model::TaxRegime,
    /// `YYYY-MM-DD`: «оценка на».
    pub as_of: String,
    /// The tax currency, lower-case (`rub`).
    pub currency: String,
    /// Set for УСН «Доходы».
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub usn_income: Option<kopek_reports::taxes::usn_income::UsnIncomeBoard>,
    /// Set for УСН «Доходы − расходы».
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub usn_expense: Option<kopek_reports::taxes::usn_expense::UsnExpenseBoard>,
    /// Set for НПД.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub npd: Option<kopek_reports::taxes::npd::NpdBoard>,
    pub unsorted: UnsortedIncome,
    /// `false`: the year's rates are the built-in estimate, not the law's figures or the user's own; «сверьте ставки».
    #[serde(default)]
    pub rates_confirmed: bool,
    /// «Ближайшие сроки»: every deadline of the year with its amount and what is paid, by date.
    pub deadlines: Vec<kopek_reports::taxes::reserve::TaxDeadline>,
    /// «Отложено на налоги» (v35-q2, v35-q3).
    pub reserve: kopek_reports::taxes::reserve::TaxReserveView,
}

/// One export of «История выгрузок»: `changed` when the rows differ from the ones exported.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxExportView {
    pub export: kopek_model::TaxExport,
    pub changed: bool,
}

/// «3-НДФЛ · пакет» and «Зарубежные счета» of a year (T125).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PersonalTaxView {
    pub year: i32,
    pub currency: String,
    pub crypto: kopek_reports::taxes::personal::CryptoGain,
    pub foreign: Vec<kopek_reports::taxes::personal::ForeignAccountYear>,
    /// The foreign-account report of `year` is due then (the built-in date, editable per year).
    pub foreign_due: String,
}

/// What `save_tax_file` writes (T124).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TaxFileFormat {
    Csv,
    Xlsx,
    /// A ZIP: the CSV, the XLSX and the year's documents (`documents/…`).
    Pack,
}
