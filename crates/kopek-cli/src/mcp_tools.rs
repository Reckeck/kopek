//! The tools of [`crate::mcp`]: one table gives each tool's schema and checks its
//! arguments, then the arguments become the same [`Command`] a command line does.

use serde_json::{Map, Value, json};

use crate::error::CliError;
use crate::{AddFlags, AddKind, Command, OperationsFlags, month};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Text,
    Number,
    Flag,
    Texts,
    Object,
    OneOf(&'static [&'static str]),
}

#[derive(Debug)]
pub struct Field {
    name: &'static str,
    kind: Kind,
    required: bool,
    about: &'static str,
}

#[derive(Debug)]
pub struct Tool {
    pub name: &'static str,
    title: &'static str,
    about: &'static str,
    reads_only: bool,
    fields: &'static [Field],
}

const fn optional(name: &'static str, kind: Kind, about: &'static str) -> Field {
    Field {
        name,
        kind,
        required: false,
        about,
    }
}

const fn required(name: &'static str, kind: Kind, about: &'static str) -> Field {
    Field {
        name,
        kind,
        required: true,
        about,
    }
}

const DRY: Field = optional(
    "dry",
    Kind::Flag,
    "Show what would be saved without saving it.",
);

pub const TOOLS: &[Tool] = &[
    Tool {
        name: "status",
        title: "Connection status",
        about: "Is Kopek open and unlocked, is this agent paired, and which areas may it read and write? Call it first when another tool fails.",
        reads_only: true,
        fields: &[],
    },
    Tool {
        name: "month",
        title: "Month analysis",
        about: "One compact answer to analyse a month: income, spent and left against the month before, the biggest categories, plan, limits that are over, pace. For a running month (`relation: current`) judge by `pace`, not against the whole month before. `left` may flatter: check `plan` and `categories.no_spending_yet` for bills not paid yet. Money put aside (`categories.savings`) is not spending.",
        reads_only: true,
        fields: &[
            optional("month", Kind::Text, "YYYY-MM; default: this month."),
            optional(
                "top",
                Kind::Number,
                "Spending categories to show (default 12).",
            ),
        ],
    },
    Tool {
        name: "accounts",
        title: "Accounts and balances",
        about: "How much money there is: the accounts with their balances and the app's own net worth. A holding with `has_rate: false` is in no total.",
        reads_only: true,
        fields: &[optional("archived", Kind::Flag, "Archived accounts too.")],
    },
    Tool {
        name: "operations",
        title: "Operations",
        about: "Operations, newest first, with the total and whether more is left (`more`, `next_offset`). A month is matched by the money date; `by_period` matches it as `month` counts it.",
        reads_only: true,
        fields: &[
            optional("month", Kind::Text, "YYYY-MM."),
            optional("from", Kind::Text, "First day, YYYY-MM-DD."),
            optional("to", Kind::Text, "Last day, YYYY-MM-DD."),
            optional("account", Kind::Text, "An account by name or id."),
            optional(
                "category",
                Kind::Text,
                "A category by name or key; its subcategories count.",
            ),
            optional(
                "search",
                Kind::Text,
                "Words in the note, categories, accounts or contacts.",
            ),
            optional(
                "kind",
                Kind::OneOf(&["expense", "income", "transfer", "convert"]),
                "Only operations of this kind.",
            ),
            optional(
                "limit",
                Kind::Number,
                "Rows to show (default 20, at most 100).",
            ),
            optional("offset", Kind::Number, "Rows to skip."),
            optional(
                "by_period",
                Kind::Flag,
                "Match the dates by the operation's period, as `month` does.",
            ),
        ],
    },
    Tool {
        name: "categories",
        title: "Categories",
        about: "The categories: key, name and group.",
        reads_only: true,
        fields: &[],
    },
    Tool {
        name: "budget",
        title: "Budget",
        about: "The limits (of the running month) and the month's plan.",
        reads_only: true,
        fields: &[optional(
            "month",
            Kind::Text,
            "YYYY-MM; default: this month.",
        )],
    },
    Tool {
        name: "regular",
        title: "Regular payments",
        about: "Regular payments and what falls due from today on (a payment is negative). What is overdue this month is in `month`, `plan.ahead`.",
        reads_only: true,
        fields: &[optional("days", Kind::Number, "Days ahead (default 30).")],
    },
    Tool {
        name: "products",
        title: "Products and prices",
        about: "The directory of bought products, or one product with its price history.",
        reads_only: true,
        fields: &[
            optional(
                "product",
                Kind::Text,
                "A product's name or id; left out, the directory is listed.",
            ),
            optional("limit", Kind::Number, "Rows or history points to show."),
            optional("archived", Kind::Flag, "Archived products too."),
        ],
    },
    Tool {
        name: "add_operation",
        title: "Add an operation",
        about: "Book an expense, an income or a transfer on a cash or bank account. Give a category with every expense and income. Call with `dry: true` first, show it to the person, and save only after a yes.",
        reads_only: false,
        fields: &[
            required(
                "kind",
                Kind::OneOf(&["expense", "income", "transfer"]),
                "Money out, money in, or money between two own accounts.",
            ),
            required(
                "amount",
                Kind::Text,
                "A positive amount as a string, for example \"12.50\".",
            ),
            optional(
                "account",
                Kind::Text,
                "The account by exact name or id (a transfer: the one money leaves).",
            ),
            optional(
                "to",
                Kind::Text,
                "A transfer's receiving account, by exact name or id.",
            ),
            optional(
                "currency",
                Kind::Text,
                "A currency code such as USD; may be left out for an account bound to one currency.",
            ),
            optional("category", Kind::Text, "The category by exact name or key."),
            optional("date", Kind::Text, "YYYY-MM-DD; default: now."),
            optional("note", Kind::Text, "A note."),
            optional(
                "counterparty",
                Kind::Text,
                "The shop or the payer (an expense or an income).",
            ),
            optional(
                "items",
                Kind::Texts,
                "Purchase lines of an expense, each `title=total` or `title=total for quantity`; the total is of the whole line.",
            ),
            DRY,
        ],
    },
    Tool {
        name: "categorize",
        title: "Change a category",
        about: "Put an operation in one category, replacing those it had. The owner is asked in the app. Call with `dry: true` first. When several categories were replaced, `undo_call` in the answer restores them.",
        reads_only: false,
        fields: &[
            required(
                "operation",
                Kind::Text,
                "The operation's id (see `operations`).",
            ),
            required("category", Kind::Text, "The category by exact name or key."),
            DRY,
        ],
    },
    Tool {
        name: "commands",
        title: "Other app commands",
        about: "The app's other commands this agent may run with `call`: area, read or write, whether the owner is asked. There are hundreds: filter them. Use it only when no other tool answers the question.",
        reads_only: true,
        fields: &[
            optional(
                "area",
                Kind::Text,
                "Only this area, for example property, taxes or contacts.",
            ),
            optional("search", Kind::Text, "Only names with this text."),
        ],
    },
    Tool {
        name: "call",
        title: "Run an app command",
        about: "Run one of the `commands` by name. Before a command whose access is `write`, show the person the exact call and wait for a yes.",
        reads_only: false,
        fields: &[
            required(
                "command",
                Kind::Text,
                "The command's name, e.g. get_net_worth.",
            ),
            optional("args", Kind::Object, "Its arguments as a JSON object."),
        ],
    },
];

impl Kind {
    fn schema(self) -> Value {
        match self {
            Self::Text => json!({ "type": "string" }),
            Self::Number => json!({ "type": "integer", "minimum": 0 }),
            Self::Flag => json!({ "type": "boolean" }),
            Self::Texts => json!({ "type": "array", "items": { "type": "string" } }),
            Self::Object => json!({ "type": "object" }),
            Self::OneOf(values) => json!({ "type": "string", "enum": values }),
        }
    }

    fn fits(self, value: &Value) -> bool {
        match self {
            Self::Text => value.is_string(),
            Self::Number => value
                .as_u64()
                .is_some_and(|number| u32::try_from(number).is_ok()),
            Self::Flag => value.is_boolean(),
            Self::Texts => value
                .as_array()
                .is_some_and(|items| items.iter().all(Value::is_string)),
            Self::Object => value.is_object(),
            Self::OneOf(values) => value.as_str().is_some_and(|text| values.contains(&text)),
        }
    }
}

/// The tool as `tools/list` gives it.
pub fn definition(tool: &Tool) -> Value {
    let properties: Map<String, Value> = tool
        .fields
        .iter()
        .map(|field| {
            let mut schema = field.kind.schema();
            schema["description"] = json!(field.about);
            (field.name.to_owned(), schema)
        })
        .collect();
    let needed: Vec<&str> = tool
        .fields
        .iter()
        .filter(|field| field.required)
        .map(|field| field.name)
        .collect();
    json!({
        "name": tool.name,
        "title": tool.title,
        "description": tool.about,
        "inputSchema": {
            "type": "object",
            "properties": properties,
            "required": needed,
            "additionalProperties": false,
        },
        "annotations": {
            "title": tool.title,
            "readOnlyHint": tool.reads_only,
            "destructiveHint": !tool.reads_only && tool.name != "add_operation",
            "idempotentHint": tool.reads_only,
            "openWorldHint": false,
        },
    })
}

fn bad(message: String) -> CliError {
    CliError::new("BAD_ARGS", message)
}

fn check(tool: &Tool, arguments: &Map<String, Value>) -> Result<(), CliError> {
    for (name, value) in arguments {
        let field = tool
            .fields
            .iter()
            .find(|field| field.name == name)
            .ok_or_else(|| bad(format!("`{}` takes no `{name}`", tool.name)))?;
        if !value.is_null() && !field.kind.fits(value) {
            return Err(bad(format!(
                "`{name}` does not fit {}",
                field.kind.schema()
            )));
        }
    }
    for field in tool.fields.iter().filter(|field| field.required) {
        if arguments.get(field.name).is_none_or(Value::is_null) {
            return Err(bad(format!("`{}` needs `{}`", tool.name, field.name)));
        }
    }
    Ok(())
}

/// Arguments that passed [`check`].
struct Checked<'args>(&'args Map<String, Value>);

impl Checked<'_> {
    fn text(&self, name: &str) -> Option<String> {
        self.0.get(name)?.as_str().map(str::to_owned)
    }

    fn needed(&self, name: &str) -> String {
        self.text(name).unwrap_or_default()
    }

    fn number(&self, name: &str) -> Option<u32> {
        u32::try_from(self.0.get(name)?.as_u64()?).ok()
    }

    fn flag(&self, name: &str) -> bool {
        self.0.get(name).and_then(Value::as_bool).unwrap_or(false)
    }

    fn texts(&self, name: &str) -> Vec<String> {
        self.0
            .get(name)
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|item| item.as_str().map(str::to_owned))
            .collect()
    }
}

/// The command a tool call stands for.
pub fn command(tool: &Tool, arguments: &Map<String, Value>) -> Result<Command, CliError> {
    check(tool, arguments)?;
    let args = Checked(arguments);
    Ok(match tool.name {
        "status" => Command::Status,
        "month" => Command::Month {
            month: args.text("month"),
            top: args
                .number("top")
                .map_or(month::DEFAULT_TOP, |top| top as usize),
        },
        "accounts" => Command::Accounts {
            archived: args.flag("archived"),
        },
        "operations" => Command::Operations(OperationsFlags {
            month: args.text("month"),
            from: args.text("from"),
            to: args.text("to"),
            account: args.text("account"),
            category: args.text("category"),
            search: args.text("search"),
            kind: args.text("kind"),
            limit: args.number("limit"),
            offset: args.number("offset").unwrap_or(0),
            by_period: args.flag("by_period"),
        }),
        "categories" => Command::Categories,
        "budget" => Command::Budget {
            month: args.text("month"),
        },
        "regular" => Command::Regular {
            days: args.number("days"),
        },
        "products" => Command::Products {
            product: args.text("product"),
            limit: args.number("limit"),
            archived: args.flag("archived"),
        },
        "add_operation" => {
            let flags = AddFlags {
                amount: args.needed("amount"),
                account: args.text("account"),
                to: args.text("to"),
                currency: args.text("currency"),
                category: args.text("category"),
                date: args.text("date"),
                note: args.text("note"),
                counterparty: args.text("counterparty"),
                items: args.texts("items"),
                dry: args.flag("dry"),
            };
            Command::Add {
                kind: match args.needed("kind").as_str() {
                    "expense" => AddKind::Expense(flags),
                    "income" => AddKind::Income(flags),
                    _ => AddKind::Transfer(flags),
                },
            }
        }
        "categorize" => Command::Categorize {
            operation: args.needed("operation"),
            category: args.needed("category"),
            dry: args.flag("dry"),
        },
        "commands" => Command::Commands {
            area: args.text("area"),
            search: args.text("search"),
        },
        "call" => Command::Call {
            command: args.needed("command"),
            args: arguments
                .get("args")
                .filter(|value| !value.is_null())
                .map(Value::to_string),
            args_file: None,
        },
        name => return Err(bad(format!("no tool `{name}`"))),
    })
}
