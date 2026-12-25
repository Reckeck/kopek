# User guide

How to use Kopek. The wording of the buttons follows the app; the short "What's new" texts in the app
(Settings › About › What's new) describe each change in detail. Sections are added together with features.

## Getting around

- **The sidebar** has four sections: **Home**, **Budget**, **People** and **Capital**. At the bottom are
  **Settings** and **Lock**. On a phone the four sections are a bottom bar. **Budget** has four pages —
  **Month**, **Operations** (the journal), **Upcoming** (what comes and goes in the next 30 days) and **Reports**: sub-items under **Budget** in the sidebar, one row of tabs over the page on a
  phone. Alt 1–4 open the sections.
- **New transaction** (the button at the top of the sidebar, a "+" on a phone) opens the quick add form from any
  screen. In **Settings › Device › Keys** you can set a shortcut that opens it even from another program (off by
  default; on Hyprland and other tiling managers you add a line to the compositor config, the app shows the ready
  line).
- **Search and commands: Ctrl+K.** It finds operations, accounts, people, categories and pages, and runs commands.
  The "Help" command (or the **?** key) explains how to search and lists every shortcut.
- **Reading column and panel.** A screen is one column. A click on a row opens its details (an operation, a goal, a
  person) in a panel next to the column, on a phone in a sheet over it. Names inside the details are links, and a
  right click (on a phone the "⋯" button) on a row, an account or a person opens its quick actions.
- **The profile menu** (the round button at the top right) holds the vault: its name and protection level, **Lock**,
  **Notifications**, **Recurring and automations**, **Sync and devices**, **Save a backup**, **Tools**, **Help and learning**
  and **Switch vault**. Categories live in **Settings › Accounting**.
- **Tours and the sandbox.** Every screen has a short tour (**?** in the header; on the first visit it starts by
  itself); **Help and learning** in the profile menu opens it, the lessons, "What's new" and the shortcuts.
  **Settings › About** has "Help and tours", "What's new" and the **Sandbox**: a copy with made-up data where
  you can try anything; nothing reaches your vault.

## Home

The first screen shows, top to bottom:

- **Figures:** what you can spend today (and whether you are "in pace"), capital and its change over the month, the
  next payment, and the lowest balance in the next 30 days.
- **To do:** questions that wait for you, for example "Salary arrived: split it?", "Has the money arrived?", an
  interest payment to check, a skipped run to record.
- **Next 7 days:** payments, receipts, reminders and expectations of the week; "Upcoming" opens **Budget › Upcoming**.
- **Accounts** with their balances, **Recent operations** and **Where the money went** for the month, with a link to
  the report.

**Customize** chooses which blocks to show and in what order; "Reset" brings the default back. An empty Home offers
"See an example" (the sandbox).

## Accounts and capital

An account is a place where money is: cash, a bank card, a deposit, an exchange, a crypto wallet, property or a
loan. **Capital** shows them all: the total and its history for 1M, 3M, 1Y, All or your own period, what it is made
of (**Everyday**, **Savings**, **Crypto**, **Property**, **Investments**, **Business**), and **Needs attention**
(a valuation that is not updated, missing prices or rates, a failed read of an address). **Add account** is at the top.

- **Cash** is created together with the vault and there is always just one: it keeps its sums per currency and
  cannot be archived or deleted.
- **Banks, savings and deposits, exchanges, crypto wallets, property, loans** are added by you.

### Create an account

**Add account** first asks for a type, then only the fields it needs: for property, what it is (a home, a car, a
plot or something else), for a loan its terms, for a deposit or savings account the rate, the term and the day the
interest arrives. **"As of"** under the opening sum lets you start the account's history from a past day. An opening
balance is recorded as one "Opening balance" operation, which is neither income nor spending.

### The account page

An account has one page with a switch: the account itself, **Balance history** and **Statement**. The page shows
**General**, **Accounting** and **Danger zone** in place: each row changes its value on the spot. Further cards depend
on the account: **Sub-accounts**, **Automations** of this account and its sub-accounts, **Interest** and **Terms** of
a deposit or savings account, **Planned and in transit**, a goal's "after arrival" band. The page also has
**Transfer**, **Reconcile** (bring the book balance to the real one with a correcting operation that can be edited)
and **More** (new sub-account, change the kind or merge, archive).

An account can be kept in its own currency: the page then shows its sums in that currency, with the amount in your
main currency under it. The account settings have a "Currency" row.

### Sub-accounts: a strict binding

A sub-account is a part of an account of the same type that holds **exactly what it is bound to**. The templates
depend on the account type:

| Account | Sub-accounts | Binding |
|---|---|---|
| Cash | Pocket | currency |
| Bank | Card, Account, Deposit, Savings, Credit card | currency |
| Crypto | Token | token and network |
| Exchange | Spot, Futures, Earn, Trading pair | market or pair |

A trading pair (for example, **BTCUSDT**) holds both coins and exchanges them in both directions. An operation with a
foreign asset will not go through: "The transaction does not match the sub-account's binding". Nesting is one level.
A sub-account is created with **New** on the "Sub-accounts" card or **More › New sub-account**. It can be moved only
to another account of the same type.

An account can also be only a group of sub-accounts: in the "Sub-accounts" card the **Main** line has
"Turn off the main balance" (the switch "Own money on the main balance" in the account settings). It turns off only
when the main balance is zero.

### Envelopes

An envelope sets part of the money aside for a purpose **without moving it**: the money stays in the account but is
marked as taken. "Put aside" takes from the free balance, "Release" returns to it. If a spend would dip into the money
set aside, the form warns you. An envelope can be linked to a goal: the goal's progress equals the amount in it.

### What the money is for

In the account settings you choose **what this money is for**:

| Purpose | What it means | Example |
|---|---|---|
| Everyday | spending and income show in the daily budget | cash, a salary card, a credit card for purchases |
| Savings | moving money here is "put aside", not "spent" | a deposit, a savings account |
| Investment | trades and price swings stay out of the budget but count in net worth | an exchange, a crypto wallet, a flat |
| Not mine / transit | neither in the budget nor in net worth | a shared family account, a friend's money |

The purpose is filled in by itself from the type and template (a deposit is savings) and rarely needs changing.
Loans are never part of the budget. A **business account** (a mark in its settings) stays out of "Left to spend", and
its card shows what is free and what is set aside for taxes.

### Archive and deletion

- **Archiving** moves the account and all its sub-accounts to the archive. Archived sub-accounts are muted on the
  page and folded into "Archive · N". A sub-account cannot be restored while its parent is archived. An archived
  account's page says so and has "Restore from archive".
- Only an empty account can be **deleted**: no operations and no sub-accounts. An account with history is archived.

### Deposits and interest

A deposit or savings account has terms: the rate with its history, capitalization, the closing day ("Closes", from a
calendar), the top-up window, and the day the interest arrives. The app books the interest on that day and **To do**
asks whether it is right ("Right" or "Correct" to the sum the bank paid). **Close deposit** shows the interest lost at
once, the sum goes "in transit" until it reaches the account, and a deposit that allows it has "Partly".

### Property, a car and utilities

- **Property** has a kind (home, car, plot, other) with its own fields. A purchase is an operation: a price from an
  account debits it, "Don't debit, just count it" counts the value without a debit. A **rented** home is not part of
  your capital and has no price or valuation; its address, utilities and rent payment stay.
- **Value:** "Change value" adds a dated valuation; between valuations the value moves smoothly and the history
  before the date is not rewritten. A valuation can "Grow with inflation" (a home and a plot) or wear down (a car):
  capital changes, the budget does not.
- **A car** has insurance dates (shown under "Coming up"), a **service log** ("Service record": amount, work,
  mileage and account, linked to the car), "Update mileage" and "Service done", and what owning it costs per month and
  per kilometre.
- **Utilities** live on the home's page: the month's bill, meters, items and history; **Budget › Regular ›
  Utilities** is the overview of every property's bill. See "Utilities" below.

### Crypto

Coins, DeFi positions and operations from public addresses and a read-only Bybit key are a module that is on at
protection level 3 (below it a screen says what it is and offers "Raise the level"). In **Settings › Modules** it can
be turned off and on again, the data is kept. In Capital the **Crypto** group lists its accounts and "Coins and DeFi";
a coin or a DeFi position opens on a screen of its own (value, a chart with your buys and sells, where it is held,
its price with the source, alerts). Tokens that came to an address on their own wait in quarantine until you press
"Recognise". The app only reads an address; it never takes a seed phrase or a private key.

## Operations

**Operations** (a page of **Budget**) has a switch at the top: **List**, **Calendar**, **Bonuses**, **Taxes** and (with the crypto module on)
**Crypto**; on a phone the calendar opens from the search row and the others from **Filter**, and a chip leads back to the list. The list has a month, an account filter ("All accounts"), **Filter** and **Export**.

### Quick add

**New transaction** asks for the kind, the amount (its currency sits on the right of the field), the account, the
category, the date and a note.

| Kind | When |
|---|---|
| **Income** | Money came from outside: salary, cashback, a gift. For property, "Acquire" |
| **Expense** | Money is gone for good: a purchase, a bill, loan interest |
| **Transfer** | One asset between two places, at least one of them yours: between your accounts, to a person or a company |
| **Exchange** | You give one thing and get another: a currency exchange at a bank or an exchanger |
| Spot trade, Futures, DeFi, Sell property | Special: only for suitable accounts |

- An income and an expense need a category: if you do not choose one, the app takes it from the rules in the
  categories. The picker shows chips in one row; "More" opens the full list with search and "Create «…»".
- The fee is deducted separately; the recipient of a transfer receives exactly the stated amount. A transfer between
  sub-accounts of one account is **internal**: neither income nor spending.
- The price is fixed **at the rate on the operation date**; "without a rate" marks an operation that has none yet and
  gets it at the next rate refresh. A typed price does not change.
- **What will happen** shows how the balances change (was → will be), where the operation lands in the budget, and
  warns about a negative balance, a credit card limit or spending from envelopes.
- **Repeat** copies an operation, **Ctrl Alt Enter** saves it and opens the next one linked to it in a chain.
  A transfer can go to a person or a company, and an exchange has "Through" (an exchanger, a P2P platform) and your
  own rate.

### The period of an operation: "What for"

An income or an expense has a **"What for"** chip next to the money date: a salary paid on 5 November can be for
16–31 October. The chip offers a month, a half, a quarter, a year, your own range up to 366 days or a ready pick like
"for last month". A category can have a **default period** (for example "for the previous month" for a salary), and it
is filled in by itself. A period longer than a month can be **spread over months**: evenly, by days or by hand (a
12,000 yearly insurance gives 1,000 to each month). The list marks such an operation "for Oct", the filter has "For
period", and **Budget** has a switch **By period / By money date** that decides whether an October salary paid in
November counts in October or in November (the choice is kept in the vault).

### Templates, plans and parts

- **Templates:** an income or expense shows chips like "Advance · for Nov 1–15" that fill the category, account,
  amount and period; the "Templates" chip manages them.
- **Planned and in transit:** the date offers "Plan for a date", "Money in transit" and "Expect a refund": the sum
  waits instead of being booked now. The **Planned** page (profile menu) lists what is in transit, awaited and set
  aside; "Arrived" can link an operation you already booked. Capital shows your own money between accounts as "In
  transit" and expected money apart.
- **An income on several accounts:** "Split across accounts" (or **Split to accounts** on an income's card)
  distributes it to accounts, envelopes and goals; every part is a linked transfer, folded under the income in the
  list. A regular income can have a **"Where it goes"** rule, and a part can be "Moved later".
- **Business operations:** on a business account quick add has a "Business" chip, what the money is ("Client
  payment", "Own transfer", …) and how much is set aside for tax.

### Receipt amount

When a purchase is paid in one currency and the receipt is in another (36 USDT left the card, the receipt says
1,200 THB), pick the receipt's currency right of the amount of an expense and type the price; **Списано** below is
what left the account. Or the other way round: type what left the account and put the prices into **Что купили**
(below).

- Under the field you see the card's rate and how it differs from the **rate of the day** of the purchase ("card is
  more expensive than the market by …", "at the market rate"), and roughly how much the difference cost you in the
  paid currency. With no rate for that day only the card's own rate is shown.
- The receipt amount is a separate field: the balance, the wallets and the result of trades do not change, because
  what left the account is still the money fact. If the receipt is in the paid currency, leave the field empty.
- Budgets and reports **in the receipt's currency** count the receipt amount; every other currency still counts what
  left the account. The operation card shows the rate and the difference, and **Edit** opens the same fields.

### What was bought

An expense has the chip **Что купили**: the price tags of what you bought, each with a price and, if you like, a
name. Enter adds the next line.

- Paid in one currency, priced in another (36.80 USDT left the card, the tags are 800 and 400 THB): type the amount
  that left the account on top, open **Что купили**, pick the shop's currency on the first tag and type the prices.
  The price of the purchase is their sum, and the line under the tags shows the **loss on the conversion** against
  the rate of the day (or a gain, or "no rate" when there is none).
- Only the tags, no amount: the amount that will leave the account is estimated by the rate of the day and the card's
  fee; type the exact one on top when the statement comes.
- Tags in the paid currency are only a list: their sum may be lower than the purchase, the rest shows as
  **Остальное**; higher is refused.
- The operation card lists what was bought above **Во сколько обошлось**; **Edit** changes the list. Templates do not
  keep the tags.

### Cashback

- **The card's rule:** in the account settings, the **Кэшбэк** block (**Правило кэшбэка**) sets the percent, the
  maximum per purchase and per month, **Покупка от** (a minimum), the categories with no cashback (subcategories
  included), where it arrives (**Куда приходит**, **В чём приходит**) and **Приходит через** (days after the
  purchase; 0 means do not wait and book it at once).
- **A proposal per purchase:** on a card with a rule, Quick add shows a chip **Кэшбэк 1 USDT** under the amount. Tap it
  to change the amount, the asset or the account, or to tick **Уже пришёл**; 0 means no cashback.
- **Arrived or expected:** an arrived cashback is a separate income in the category "Cashback", linked to the
  purchase. An expected one stays on the purchase with the date it is due; **Пришло** (also on the operation card) books it with what
  really came, which may differ in amount and currency. **Отвязать** unlinks it from the purchase.
- **In the budget:** the card shows **Потрачено 36 USDT · Кэшбэк −1 USDT · Итого 35**, and the budget counts the
  purchase net of the arrived cashback (36 − 1 = 35) in the month and category of the purchase. A linked cashback is
  not counted a second time as income. An expected cashback is shown but does not reduce the spend yet. If you
  delete the purchase, an arrived cashback stays as ordinary income and an expected one is cancelled.

### Find and change

The list is filtered by kind, account (several at once, with or without sub-accounts), people, categories, period
and text (note, category, asset, account, person, hash). It can keep only what was made automatically ("auto",
"accrued", "import") or only what you entered by hand. Tick several rows to change their category, move them to
another day, add them to a chain, delete them or **Export** them to CSV (with their files in one zip if you want).
An operation can be edited in full, and after an edit the notification offers "Undo". **Calendar** shows spending by
day with the day's limit as a fill, week totals and upcoming payments; a click on a day lists its operations.
**Bonuses** keeps loyalty programmes with points and expiry apart from accounts.

### Losses and chains: RUB → USDT → THB via an exchanger

An example: rubles are exchanged for USDT at an exchanger, USDT for baht.

1. Create the contact **skycapital** in **People › Contacts** (a company or an exchanger).
2. On the ruble card: **Exchange**, give 10,000 RUB from the card, get 98 USDT into an account, "Through" is
   skycapital. The deal rate can be typed by hand and is saved as is.
3. Open the operation (a click on the row) and continue the chain: a new operation opens from the account where the
   USDT arrived and joins the same chain. Exchange 98 USDT for 3,400 THB.

An operation's **loss** is the fee plus the difference between what was given and received at the **market** rate at
that moment. If the market gave 100 USD for 10,000 RUB and you got 98 USDT, the loss is 2 USD. The list shows "loss
N"; the card shows amounts, the deal rate, the fee, the loss and the chain. "⋯" on an operation can add it to an
existing chain, move it or remove it. **Budget › Where it went** counts the losses on exchanges too.

### Blockchain look-up

If an operation has a transaction hash, the app can find its network fee and status in a public explorer. This is
**off** until you allow it (the question appears at the first operation with a hash; the switch is in Settings). Only
the hash and the network are sent. **Apply** adds the fee if there was none, **Dismiss** leaves the operation as it is.

## Budget

**Budget** is a month (step it with ‹ ›). It is useful without limits too:

- **The month's pace** (the gear "Set up budget" has the rest): what is left until the end of the month, how much per
  day, whether you are in pace.
- **Limits by category** with shares of subcategories ("Limit +" at a category sets one; a limit can be in any
  currency, spending is converted at the rate of its date).
- **Regular** payments and incomes, **Goals** and **Where it went**.
- Links to **Regular**, **Categories** and **Tools** (a pop-up), and **Taxes** if you turned them on.

### Daily budget

"Left to spend today" counts accounts with the purpose "Everyday". **Set up budget › Settings** has the savings
percentage, the usual monthly income and spending (used until three full months of operations exist), the time zone
and the **Daily budget** mode:

- **Month, carrying over the rest** (default): `(income − mandatory − planned savings) / days in the month`.
  Underspending is carried to the following days, overspending reduces them; from the 1st the balance starts anew.
- **Until the next income:** the free balance of everyday accounts minus mandatory payments before the next salary,
  divided by the days until it.

A transfer from an exchange to a card tops up the budget, it is not income. A business account is not counted.

### Goals

A goal opens on a screen of its own: what is saved, a chart with the needed and the current pace, **Put aside / Take
back**, **Pause** and **Edit**. **Needed a month** is `(amount − saved) / remaining months`; the card says whether the
goal is realistic, the forecast gives the pace now and when the goal is reached at it. If two goals share an account,
its balance is split in proportion to the planned contributions; no goal gets more than its amount.

### Where it went

One sentence about the month and a table whose rows open in place: spent (in limits), moved to your own accounts,
invested, lent, lost on exchanges, left on accounts. Figures lead to the operations they are made of. Transfers
between your accounts and debts are not spending.

### Categories

**Budget › Categories** (also in the profile menu): a table of income and spending categories with subcategories
("Groceries › Water"; drag a row onto another category to nest it), icons and colours, and **Rules** (add, reorder,
switch on and off): a rule puts an operation into a category by its text. Each category has a group (income,
mandatory, everyday, savings or bookkeeping); bookkeeping ones (trading, transfers, exchange) are not part of the
budget. A category can have a default period and can be marked essential or passive income.

### Upcoming and utilities

**Budget › Upcoming** is one feed of the next 30 days: the money in transit on top (**Arrived**, **Shift**, **Cancel**
in the row), then day by day the payments, bills, debts, reminders and the money you expect, with the totals
**Coming in** and **Going out** in the main currency. **Plan** and **Expecting money** add a planned transfer or
awaited income (at the advanced level; the simple level shows no expected money), the finished ones fold into
**Done**, and the **Utilities** of your property follow as a part of the page.

### Notifications

**Notifications** in the profile menu is one page with four views: the **Journal** of what the app told you (the
unread count is on its chip; **Read all**), **Reminders**, **Price alerts** (advanced level) and **What to send**, the
categories of notifications. **Settings › Accounting › Notifications** leads there.

**Utilities** live inside property: a home's page or **Budget › Upcoming**. Three kinds of bills:

- **By meter** (electricity, water, gas): a unit and a tariff. Once a month you enter a reading; the amount is
  (reading − previous reading) × tariff. The app does not accept a reading lower than the previous one.
- **Fixed** (internet, phone): the amount as last time.
- **Rent:** the amount per month, the payment day and a deposit added to the first payment. If an automation pays the
  rent, link it so it is not counted twice in the plan. The rent is a line of the home's month bill: it is paid in
  the same month sheet as the utilities («Оплатить аренду» opens that sheet), but it is left out of the bill's
  average and change, which compare utilities.

The month sheet offers the last six months up to the **current** one and opens on the previous month while it still
has something to pay, else on the current month, so a bill paid in advance is entered in its own month.

The card shows the monthly amount, the change against the previous bill, the 6-month average, the forecast for next
month and an "unusually high" mark. **Pay** opens the expense form with the amount, category and bill name filled in;
**Readings** enters the meter. When you change a tariff or an amount, the app asks from which month it applies;
earlier bills stay as they were. **Past months…** in a bill's menu moves your data from another app: readings and
payments are dated in their months at the price of that time (readings only, if you wish), months already paid are
skipped, and the run can be undone.

**Readings from the paid sum.** For a one-rate meter you can type only the amount you paid in the month sheet: the app
counts the reading from it, the previous reading and the formula, and writes it when you pay. Such a reading is marked
«по сумме» (from the sum); typing the real reading replaces it. The sheet's «Readings and formula» block and the
**Meter** block in the operation's card show was → now, the used, how the reading came and the formula in force; the
month's formula and the operation's own formula can be edited there (a paid month keeps it and counts the readings
again). When the paid sum differs from the formula's, the row says **Does not add up** (the sum, the formula's amount,
the difference) and **Fix the formula** opens the month's formula. Old payments that have no reading can be counted at
once: in the meter's sheet press **Count readings from payments** (a one-rate meter only). It lists the paid past months
without a reading and the reading each would get (was → now, the used); a meter without any reading asks for one
starting reading first. Nothing is written until you press **Save readings**.

### Tools

**Tools** (profile menu, Budget, Ctrl+K) are small pop-ups, not pages (a sheet from the bottom on a phone): the
**Savings calculator** (how much to put aside to reach a goal in time, and the other way round), the **Currency
converter** and **Rates**: which currencies and coins to follow (also in **Settings › Appearance**). They record
nothing.

## People

**People** has two views: **Balances** and **Contacts**. **Balances** shows who owes you and whom you owe, debts by
month and who has owed longest, and the **Events**. **New event**, **New contact** and **Split an expense** are at the
top.

### Contacts and requisites

**Contacts** is the table of people, companies and exchangers. A contact page is edited in place and saves by itself.
A requisite (a card, IBAN, phone, link or crypto address) is recognised by itself with its network and can be
corrected; a company keeps a history of its requisites in dated versions. "Fill by INN / VAT ID" on a company finds
its data in public registers (EGRUL, VIES), only when you press it. Contacts can be imported from vCard and CSV. A
contact with operations is not deleted but archived.

### Debts with people

A transfer to a contact with "As a loan: it comes back later" is a debt: lent, borrowed, repaid, got it back. The
amount is computed from those operations and counted in capital but not in income and spending. A debt can have a
return date and a note; an overdue one is visible in the calendar. For a person who owes you the row's "⋯" menu has
**Remind** and **Remind in a week** (a reminder for you in 7 days, shown in Home "Next 7 days"), and "Remind" makes a
ready text for the chat.

### Events: shared expenses

**New event** takes a name, a day or a range, the currency, the rounding of shares, and people from your contacts or
guests. An event has three tabs: **Purchases** (what was bought, who paid, how to split: equally, only these people,
by units), **Who pays whom** (the debts netted into the fewest transfers) and **Plan** (planned against bought).
**Settle up** records the returns (partial ones too, undone from the notification); **Share** makes a ready text with
shares, who pays whom and the organizer's requisites. When someone else leads the event, "Pay my share" fills in the
sum and the recipient. A contact's page shows its shared events, and the calendar shows your part of what another
participant paid.

### Documents and taxes

See "Taxes and documents" below.

## Automations

**Automations** is one place for everything that fires by itself: **Money on a schedule** (regular payments and
incomes, transfers to your accounts or to people), **Reminders and alerts** (reminders and price alerts), **Advanced**
(schemes built from blocks) and what the app does itself (interest, utilities). A row opens its editor at once.
**New automation** starts from a goal; the name is made for you ("Internet · 99 ₽ · on the 21"), and "From a
template" offers ready ones (salary, a card payment, DCA, rent, tax, a loan payment). An account's page shows its own
automations. Days and months follow the time zone from the budget settings.

- **Salary:** a template with "From" (the employer), an advance, a bonus once a quarter, and **"Where it goes"**
  (accounts, envelopes, goals, "keep at least on the card"). A regular income that asks before booking waits in
  Home **To do**: split it as usual, decline or enter another amount.
- **Before an expense is created the balance is checked** of the account on its date. If there is not enough, the
  operation is not created, a notification arrives, and the run waits for **Retry** or **Skip**.
- **Journal:** every run with its result (Done, Skipped, Errors, "Waiting for me"); a row leads to the operation it
  recorded or the question. A skipped run can be recorded later ("Record").
- **As of a past date…** in an automation's "⋯" menu asks "Record it?" for every scheduled day from a start date up
  to today.
- **Price alerts** fire once when the price crosses the level (in your main currency) and are armed again after
  editing. A reminder and an alert arrive as a system notification while the app is open and the vault is unlocked.
- **Sources:** paste the address of a page, JSON or file and click the number you need; the value can become a
  currency's inflation, an asset's price or a prompt to update a deposit rate. A source is marked "Broken" after three
  failures, and a jump of more than 10x waits for your confirmation.

## Taxes and documents

Both are optional and off until you turn them on.

- **Taxes:** in **Settings › Taxes and reporting** choose "I run a business" (self-employed, a sole trader on USN or
  OSNO, or a company) and/or "Personal taxes" (broker, deposits, crypto, foreign accounts). Kopek prepares data for
  reporting and exports it; it does not file declarations and does not replace an accountant. With business on,
  **Budget › Taxes** shows the year's tax and contributions, the nearest deadlines (and a calendar), the quarters and
  the **Tax reserve**; **Tax export** gives KUDiR, declaration data, the NPD register and the operations for the
  accountant, checked before the files are made; the personal block prepares the 3-NDFL pack and the data on foreign
  accounts.
- **Documents** (a row of the taxes card in the Budget and the "Documents" block of a contact; **Settings › Documents** for the setup): a list of invoices, acts and contracts with
  states and "overdue", an editor (lines, term, country template, **Issue**, a print-ready PDF and the signed scan),
  "Make the act" on a paid invoice, your own templates, and per-country number masks, signature and stamp. A company's
  page shows its documents.

### Taxes on a receipt

On an expense, **More › Налоги по чеку** records the VAT, sales tax, service charge or another tax shown on the
receipt: as an amount or a percent, **Включён** in the price or **Сверху**. It is a breakdown of what was already
paid: the amount and the category do not change. The card lists the taxes under the operation.

### The "Налоги" view: how much tax you paid

**Operations** has a **Налоги** view next to **Bonuses**; it works even when the Taxes section is off. Pick a month,
a quarter or a year to see the total, the split by kind and by month. Each amount is converted at the rate of its
operation's day; a currency with no rate is named and left out of the total.

- **In the total:** VAT, sales tax and service charge from receipts, tax withheld from incomes and the tax payments
  you tagged (taxes and contributions).
- **Apart, not in the total:** the **estimate** of the crypto tax for the year, which is marked "estimate".

### Tax withheld from an income

On an income, **More › Налог удержан** is for a salary or dividends paid after the payer's tax. Type the
withheld amount or the gross amount (**Начислено**); the other is calculated and the rate is shown. The operation
amount stays what **arrived**, so the budget counts the net. The card shows **Начислено · Налог · Пришло**, the month
summary has **Доходы до налога** beside the arrived income, and the **Налоги** view counts the withheld tax as paid.
Kopek does not calculate this tax; it records what the payer withheld.

### Crypto trades for the tax return

With personal taxes on, **3-НДФЛ · пакет** shows the year's crypto sales and exchanges from your personal accounts:
**Сделки за год** (proceeds, cost, fee and result of each trade, a trade with an unknown cost is flagged **Стоимость
неизвестна**) and **По активам**. The cost method is named in the line "Метод учёта стоимости: средняя стоимость"
(average cost; FIFO and similar methods are not built). The estimate of the tax uses the rate you set in **Settings ›
Taxes › Личные налоги**; with no rate there is no estimate. The table can be saved as **CSV**, **Excel** or a **ZIP**
for the return. It is a hint for filling it in, not a declaration.

## Loans and debts

- **A loan, mortgage, credit card** is an account of the "Loan" type. You received a loan on a card: "Transfer" from
  the loan account to the card; a purchase with a credit card: "Expense" from it; a payment: "Transfer" from the card
  to the loan account. The debt is a negative balance and counts in capital.
- **Debts with people:** see "Debts with people" in People.
- **Property:** "Acquire" with a unit price, later a value change; see "Property, a car and utilities".

## Levels and modules

Kopek is several apps in one, so it shows only what you need. Two independent choices:

- **Level.** **Simple** shows the money app: Home, Operations (list and calendar), Quick add with amount, category,
  account, note and transfer, Budget limits and "Where it went", accounts, goals, regular payments, reminders, debts
  and people, categories, and the everyday settings (language, theme, currency, protection, backup, sync).
  **Advanced** adds sub-accounts and envelopes, spending periods, income distribution, exchange chains, fees and
  losses, receipt amounts, cashback and bonuses, month pace, forecast and scenarios, planned and expected payments,
  Automations, contact bank details and events, the "Taxes" view of Operations, import and export, the JSON editor
  and theme import.
- **Modules.** Whole areas for those who need them: **Crypto** (exchanges, wallets, DeFi; needs protection
  level 3), **Business** (the tax board, calendar and reserve, the "3-NDFL package", foreign accounts, documents,
  business accounts, the Taxes and Documents sections of Settings) and **Property** (utilities and meter readings,
  vehicles, property). A module works at either level.

**Switching deletes nothing.** The level and the modules hide only the places where you *create* something and the
screens that would be empty. What you already have stays visible and reachable: an envelope in a simple vault still
shows its rows and its screen, a cashback rule stays on its account, utilities stay on their view. Switch back and
everything is as it was.

**Where to switch.** A new vault asks once: the **What you need** step of the create wizard has the two level cards
(Simple is preselected) and the three modules, all off. Later: **Settings › Level and modules**, one tap. A vault
created before levels existed opens as Advanced, with each module on when the vault has data of it. An old address of
a hidden area (a link, a bookmark) opens a short explanation with a button that turns the area on.

## Settings

**Settings** is a list of sections:

| Section | What is in it |
|---|---|
| **Appearance** | theme (Light, Dark, Auto) and a colour theme for each, language, main currency, followed currencies and rates |
| **Accounting** | categories and rules, data sources; a link to **Notifications › What to send** |
| **Level and modules** | the level (Simple, Advanced) and the modules Crypto, Business and Property on and off |
| **Taxes and reporting** | the blocks above |
| **Documents** | country templates, numbering, signature |
| **Vault** | the protection level (1 password, 2 PIN and fingerprint, 3 device key), autolock, quick entry, changing the password, backups and an external copy |
| **Sync** | devices, history, vault transfer ([docs/sync.md](sync.md)) |
| **Device** | autostart, tray, shortcuts (a global shortcut for quick add) |
| **About** | version, "What's new", "Help and tours", the sandbox |

- **Your own theme:** **Appearance › "Import a theme"**: choose a `.css` file (one `:root { --token: value; }` rule,
  up to 64 KiB) or paste an `https://` address; it is fetched once and never by itself. The app lists problems with
  line numbers; if some colours are hard to read you can still "Use anyway", and the theme gets a "low contrast"
  badge. Imported themes can be edited, exported, updated from their address on demand and deleted. They stay on this
  device. "Reset to default theme" in the same place always works.
- **Protection:** autolock closes the vault when idle (15 minutes by default), on sleep and on the screen lock; it
  cannot be turned off while the device holds exchange keys. Level 3 can open the vault with Touch ID, Windows Hello
  or an Android fingerprint. There is no password recovery: back up the vault.
- **Add a device:** **Sync › Add a device** has two choices. On one of the two devices
  choose **Show a code on this device**: it shows a QR and six digits under it for up to five
  minutes. On the other device choose **Connect to another** and then **QR** (phones: point the camera at the code;
  the app asks for the camera only now) or **Code** (type the six digits). Either way the two devices pair on their
  own: there is nothing to compare or tap, and the code works once. Three wrong tries close it; show a new one. If
  the camera is refused or missing, **Code** still works. Devices that only find each other show a banner with
  **Pair**; that path still asks you to compare six digits on both screens.
- **Send the vault to a new device:** the new device shows a QR and a code in **Receive from another device**; on the
  old one **Sync › Send to a new device** scans the QR (phone) or picks the device and types the code, then asks for
  the vault password. See [Vault transfer](sync/transfer.md); how it is protected is in [Security](security.md).
- **Moving from Multi Wallet Tracker:** on a computer the vault, settings and sync pairing moved by themselves; on
  Android Kopek is a separate app: save the vault from the old app to a file and open it in Kopek.

## Questions and answers

**Why does "Pay" for a meter say "no reading"?** First enter the reading for this month: the amount is computed from
the difference with the previous one.

**Why is the trend of a fixed bill empty?** It is built from payments made through "Pay" in the utility (they are
recognised by the bill name in the note and the category). Payments recorded by hand with a different note are not in
the trend.

**Rent is already in the automations: will it be counted twice?** No, if this automation is selected in the rent
item.

**An October salary paid in November is in the wrong month.** Check the **By period / By money date** switch in the
Budget, and the "What for" chip of the operation.

**Why does an old vault not open?** The data schema changed once on the move to the new transaction model; old files
are not converted.
