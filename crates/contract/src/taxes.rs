//! Taxes and reporting (redesign v3.5, ADR 07): the DTOs of «Налоги и отчётность».

use serde::{Deserialize, Serialize};

use mwt_model::{PersonalTaxes, Requisites, TaxRegime, TaxReserve, TaxSettings, TaxYear};

/// The tax object and one year's values as the settings show them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxSettingsView {
    pub settings: TaxSettings,
    pub year: i32,
    /// The year's values: the user's, else the example ones.
    pub values: TaxYear,
    /// The values are the boards' examples, not confirmed by the user: the UI shows «Проверьте актуальные ставки».
    pub example: bool,
}

/// One year's values; `confirm` stamps them as checked today, so they stop being an example.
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
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub year: Option<TaxYearInput>,
}

/// Activity income not sorted yet («Это доход от деятельности?»): counted in the estimate meanwhile (ADR 07).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct UnsortedIncome {
    pub count: u32,
    pub amount: mwt_base::Amount,
}

/// «Налоги» of a year: the regime's estimate, `example` while the year's values are the boards' examples.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TaxBoardView {
    pub year: i32,
    pub regime: mwt_model::TaxRegime,
    pub example: bool,
    /// `YYYY-MM-DD`: «оценка на».
    pub as_of: String,
    /// The tax currency, lower-case (`rub`).
    pub currency: String,
    /// Set for УСН «Доходы».
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub usn_income: Option<mwt_reports::taxes::usn_income::UsnIncomeBoard>,
    /// Set for УСН «Доходы − расходы».
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub usn_expense: Option<mwt_reports::taxes::usn_expense::UsnExpenseBoard>,
    /// Set for НПД.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub npd: Option<mwt_reports::taxes::npd::NpdBoard>,
    pub unsorted: UnsortedIncome,
}
