//! Node workflows (plan §16): the node catalog, saving and checking graphs,
//! running and emulating them, the journal, the confirmation queue and the
//! variables. Everything lives in core; days are cut in the zone from
//! [`current_zone`].

use crate::commands::State;
use crate::ipc::events::{AppEvent, AutomationCreated, WorkflowsRan};
use kopek_usecases::ipc_contract::events::{AutomationCreatedPayload, WorkflowsRanPayload};
use tauri::AppHandle;

use kopek_base::calendar::now_secs;
use kopek_model::Transaction;
use kopek_usecases::ipc_contract::{
    AnswerWorkflowWaitInput, DeleteWorkflowTestInput, DeleteWorkflowVarInput, DryRunWorkflowInput,
    ImportWorkflowInput, ListWorkflowRunsInput, RestoreWorkflowVersionInput, RunWorkflowInput,
    SaveWorkflowDraftInput, SaveWorkflowInput, SaveWorkflowTestInput, SetWorkflowActiveInput,
    SetWorkflowVarInput, ValidateWorkflowInput, WorkflowFromTemplateInput,
};
use kopek_usecases::ipc_contract::{
    BookSkippedRunInput, CatchUpWorkflowInput, MissedOccurrence, MissedOccurrencesInput,
    RunWorkflowAsOfInput,
};
use kopek_usecases::service::Session;
use kopek_usecases::usecases::planning::automations;
use kopek_usecases::usecases::workflow::backdate;
use kopek_usecases::usecases::workflow::{records, runs};
use kopek_workflow::service::records::{SavedWorkflow, WorkflowImportPreview};
use kopek_workflow::service::tests_def::WorkflowTestResult;
use kopek_workflow::service::{records as record_reads, runs as run_reads, vars as var_reads};
use kopek_workflow::templates::WorkflowTemplateInfo;
use kopek_workflow::{
    GraphIssue, NodeDef, QueuedActions, RunReport, Workflow, WorkflowRun, WorkflowVar,
    WorkflowWait, catalog, graph::Graph, validate,
};

use crate::commands::app_settings::current_zone;
use crate::commands::{AppState, with_vault_mut};
use crate::ipc::IpcError;
use crate::ipc::commands::ipc_commands;
use crate::ipc::ipc;

/// Most runs one listing returns by default.
const DEFAULT_RUNS: u32 = 100;

/// Every node there is, with its ports, fields and help (works locked too).
#[tauri::command]
pub async fn workflow_node_catalog() -> Result<Vec<NodeDef>, IpcError> {
    Ok(catalog().to_vec())
}

#[tauri::command]
pub async fn validate_workflow(input: ValidateWorkflowInput) -> Result<Vec<GraphIssue>, IpcError> {
    let graph = Graph::parse(&input.graph)?;
    Ok(validate(&graph))
}

#[ipc(read)]
pub fn list_workflows(vault: &Session) -> kopek_base::Result<Vec<Workflow>> {
    Ok(record_reads::workflows(&vault.doc))
}

#[ipc(read)]
pub fn get_workflow(vault: &Session, id: String) -> kopek_base::Result<Workflow> {
    record_reads::workflow(&vault.doc, &id)
}

#[ipc(write)]
pub fn save_workflow(
    vault: &mut Session,
    input: SaveWorkflowInput,
) -> kopek_base::Result<SavedWorkflow> {
    records::save_workflow(
        vault,
        input.id.as_deref().filter(|id| !id.is_empty()),
        input.workflow,
        now_secs(),
    )
}

/// Keep the editor's unsaved edits aside, to come back to them.
#[ipc(write)]
pub fn save_workflow_draft(
    vault: &mut Session,
    input: SaveWorkflowDraftInput,
) -> kopek_base::Result<Workflow> {
    records::save_workflow_draft(vault, &input.id, &input.graph, now_secs())
}

#[ipc(write)]
pub fn discard_workflow_draft(vault: &mut Session, id: String) -> kopek_base::Result<Workflow> {
    records::discard_workflow_draft(vault, &id)
}

#[ipc(write)]
pub fn set_workflow_active(
    vault: &mut Session,
    input: SetWorkflowActiveInput,
) -> kopek_base::Result<Workflow> {
    records::set_workflow_active(vault, &input.id, input.active, now_secs())
}

#[ipc(write)]
pub fn delete_workflow(vault: &mut Session, id: String) -> kopek_base::Result<()> {
    records::delete_workflow(vault, &id)
}

#[ipc(write)]
pub fn restore_workflow_version(
    vault: &mut Session,
    input: RestoreWorkflowVersionInput,
) -> kopek_base::Result<SavedWorkflow> {
    records::restore_workflow_version(vault, &input.id, &input.saved_at, now_secs())
}

/// Emulate on a copy of the vault: nothing is written.
#[ipc(read)]
pub fn dry_run_workflow(
    vault: &Session,
    app: &AppHandle,
    input: DryRunWorkflowInput,
) -> kopek_base::Result<RunReport> {
    runs::dry_run_workflow(
        vault,
        &input.graph,
        input.workflow_id.as_deref(),
        input.trigger_node.as_deref(),
        input.answers.unwrap_or_default(),
        now_secs(),
        &current_zone(app),
    )
}

/// Run for real now; its notices are shown like any other.
#[tauri::command]
pub async fn run_workflow_now(
    input: RunWorkflowInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<RunReport, IpcError> {
    let zone = current_zone(&app);
    let ru = crate::scheduler::russian(&app);
    let report = with_vault_mut::<_, IpcError>(&state, |vault| {
        vault.set_notice_language(ru);
        runs::run_workflow_now(
            vault,
            &input.id,
            input.trigger_node.as_deref(),
            now_secs(),
            &zone,
        )
    })?;
    // An agent's preview (E7) runs on the emulation copy: nothing to the window.
    if crate::scheduler::emulating(&app) {
        return Ok(report);
    }
    crate::scheduler::deliver(&app, report.notices.clone(), false);
    if !report.run.created.is_empty() {
        let _ = AutomationCreated::emit(
            &app,
            &AutomationCreatedPayload {
                tx_ids: report.run.created.clone(),
            },
        );
    }
    Ok(report)
}

/// «Запустить задним числом…»: the question «Записать?» as of a past moment; its notice is shown
/// like any other.
#[tauri::command]
pub async fn run_workflow_as_of(
    input: RunWorkflowAsOfInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<RunReport, IpcError> {
    let zone = current_zone(&app);
    let ru = crate::scheduler::russian(&app);
    let report = with_vault_mut::<_, IpcError>(&state, |vault| {
        vault.set_notice_language(ru);
        let at = backdate::moment(&input.at)?;
        backdate::run_workflow_as_of(vault, &input.id, at, now_secs(), &zone)
    })?;
    // An agent's preview (E7) runs on the emulation copy: nothing to the window.
    if crate::scheduler::emulating(&app) {
        return Ok(report);
    }
    crate::scheduler::deliver(&app, report.notices.clone(), false);
    let _ = WorkflowsRan::emit(&app, &WorkflowsRanPayload::default());
    Ok(report)
}

/// «Догнать пропущенные»: a question for each chosen missed occurrence, as of its own moment.
#[tauri::command]
pub async fn catch_up_workflow(
    input: CatchUpWorkflowInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<RunReport>, IpcError> {
    let zone = current_zone(&app);
    let ru = crate::scheduler::russian(&app);
    let reports = with_vault_mut::<_, IpcError>(&state, |vault| {
        vault.set_notice_language(ru);
        let ats = input
            .ats
            .iter()
            .map(|at| backdate::moment(at))
            .collect::<kopek_base::Result<Vec<_>>>()?;
        backdate::catch_up_workflow(vault, &input.id, ats, now_secs(), &zone)
    })?;
    // An agent's preview (E7) runs on the emulation copy: nothing to the window.
    if crate::scheduler::emulating(&app) {
        return Ok(reports);
    }
    for report in &reports {
        crate::scheduler::deliver(&app, report.notices.clone(), false);
    }
    let _ = WorkflowsRan::emit(&app, &WorkflowsRanPayload::default());
    Ok(reports)
}

/// «Записать» on a skipped run of a repeat (Q123): its planned day is booked now, without a
/// question; returns the two runs made (for the undo through `undo_backdated_runs`).
#[tauri::command]
pub async fn book_skipped_run(
    input: BookSkippedRunInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<RunReport>, IpcError> {
    let zone = current_zone(&app);
    let ru = crate::scheduler::russian(&app);
    let reports = with_vault_mut::<_, IpcError>(&state, |vault| {
        vault.set_notice_language(ru);
        kopek_usecases::usecases::workflow::book_skipped::book_skipped_run(
            vault,
            &input.run_id,
            input.amount,
            now_secs(),
            &zone,
        )
    })?;
    let created: Vec<String> = reports
        .iter()
        .flat_map(|report| report.run.created.clone())
        .collect();
    if !created.is_empty() {
        let _ = AutomationCreated::emit(&app, &AutomationCreatedPayload { tx_ids: created });
    }
    let _ = WorkflowsRan::emit(&app, &WorkflowsRanPayload::default());
    Ok(reports)
}

/// The planned moments of a repeat after `from` that never ran.
#[ipc(read)]
pub fn missed_workflow_occurrences(
    vault: &Session,
    app: &AppHandle,
    input: MissedOccurrencesInput,
) -> kopek_base::Result<Vec<MissedOccurrence>> {
    let from = kopek_base::time::unix_secs(&input.from).ok_or_else(|| {
        kopek_base::error::Error::InvalidInput(format!("«{}» is not a moment", input.from))
    })?;
    backdate::missed_occurrences(vault, &input.id, from, now_secs(), &current_zone(app))
}

/// The local days after `from` a repeat already ran, asked or was answered for (Q109).
#[ipc(read)]
pub fn taken_workflow_days(
    vault: &Session,
    app: &AppHandle,
    input: MissedOccurrencesInput,
) -> kopek_base::Result<Vec<String>> {
    let from = kopek_base::time::unix_secs(&input.from).ok_or_else(|| {
        kopek_base::error::Error::InvalidInput(format!("«{}» is not a moment", input.from))
    })?;
    backdate::taken_days(vault, &input.id, from, now_secs(), &current_zone(app))
}

/// The undo of a back-dated run or a catch-up: its questions (and anything already booked) go.
#[ipc(write)]
pub fn undo_backdated_runs(vault: &mut Session, run_ids: Vec<String>) -> kopek_base::Result<()> {
    backdate::undo_backdated_runs(vault, &run_ids)
}

#[ipc(read)]
pub fn list_workflow_runs(
    vault: &Session,
    input: ListWorkflowRunsInput,
) -> kopek_base::Result<Vec<WorkflowRun>> {
    let limit = input.limit.unwrap_or(DEFAULT_RUNS) as usize;
    Ok(run_reads::runs(
        &vault.doc,
        input.workflow_id.as_deref(),
        limit,
    ))
}

#[ipc(read)]
pub fn list_workflow_queue(vault: &Session) -> kopek_base::Result<Vec<QueuedActions>> {
    Ok(run_reads::queue(&vault.doc))
}

#[tauri::command]
pub async fn confirm_workflow_queued(
    id: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Transaction>, IpcError> {
    let saved = with_vault_mut::<_, IpcError>(&state, |vault| records::confirm_queued(vault, &id))?;
    let ids: Vec<&str> = saved.iter().map(|tx| tx.meta().id.as_str()).collect();
    let _ = AutomationCreated::emit(
        &app,
        &AutomationCreatedPayload {
            tx_ids: ids.iter().map(ToString::to_string).collect(),
        },
    );
    Ok(saved)
}

#[ipc(write)]
pub fn discard_workflow_queued(vault: &mut Session, id: String) -> kopek_base::Result<()> {
    records::discard_queued(vault, &id)
}

/// Runs asleep: timers and questions waiting for an answer.
#[ipc(read)]
pub fn list_workflow_waits(vault: &Session) -> kopek_base::Result<Vec<WorkflowWait>> {
    Ok(run_reads::waits(&vault.doc))
}

/// Answer a "Wait for confirmation" question; the run goes on at once.
#[tauri::command]
pub async fn answer_workflow_wait(
    input: AnswerWorkflowWaitInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<RunReport, IpcError> {
    let zone = current_zone(&app);
    let ru = crate::scheduler::russian(&app);
    let report = with_vault_mut::<_, IpcError>(&state, |vault| {
        vault.set_notice_language(ru);
        if let Some(amount) = input.amount {
            if !input.yes || input.stop_asking {
                return Err(kopek_base::error::Error::InvalidInput(
                    "an amount goes with a plain \"yes\"".into(),
                ));
            }
            return backdate::answer_with_amount(vault, &input.id, amount, now_secs(), &zone);
        }
        match (input.stop_asking, input.yes) {
            (true, true) => {
                automations::answer_and_stop_asking(vault, &input.id, now_secs(), &zone)
            }
            (true, false) => Err(kopek_base::error::Error::InvalidInput(
                "«never ask again» books the answer: it goes with \"yes\"".into(),
            )),
            (false, _) => {
                runs::answer_workflow_wait(vault, &input.id, input.yes, now_secs(), &zone)
            }
        }
    })?;
    crate::scheduler::deliver(&app, report.notices.clone(), false);
    if !report.run.created.is_empty() {
        let _ = AutomationCreated::emit(
            &app,
            &AutomationCreatedPayload {
                tx_ids: report.run.created.clone(),
            },
        );
    }
    let _ = WorkflowsRan::emit(&app, &WorkflowsRanPayload::default());
    Ok(report)
}

#[ipc(read)]
pub fn list_workflow_vars(vault: &Session) -> kopek_base::Result<Vec<WorkflowVar>> {
    Ok(var_reads::variables(&vault.doc))
}

#[ipc(write)]
pub fn set_workflow_var(vault: &mut Session, input: SetWorkflowVarInput) -> kopek_base::Result<()> {
    records::set_workflow_var(vault, input.scope, &input.name, &input.value)
}

#[ipc(write)]
pub fn delete_workflow_var(
    vault: &mut Session,
    input: DeleteWorkflowVarInput,
) -> kopek_base::Result<()> {
    records::delete_workflow_var(vault, &input.scope, &input.name)
}

/// The workflow as a file's text.
#[ipc(read)]
pub fn export_workflow(vault: &Session, id: String) -> kopek_base::Result<String> {
    record_reads::export_workflow(&vault.doc, &id)
}

/// Add a workflow from a file's text, switched off.
#[ipc(write)]
pub fn import_workflow(
    vault: &mut Session,
    input: ImportWorkflowInput,
) -> kopek_base::Result<SavedWorkflow> {
    records::import_workflow(vault, &input.json, &input.stores, now_secs())
}

/// What a workflow file holds and which of its wallets are missing here.
#[ipc(read)]
pub fn preview_workflow_import(
    vault: &Session,
    json: String,
) -> kopek_base::Result<WorkflowImportPreview> {
    record_reads::preview_import(&vault.doc, &json)
}

/// The gallery of ready-made workflows with defaults from the vault.
#[ipc(read)]
pub fn workflow_templates(vault: &Session) -> kopek_base::Result<Vec<WorkflowTemplateInfo>> {
    Ok(records::workflow_templates(&vault.books()))
}

/// Build a template's workflow from its form and save it switched on.
#[ipc(write)]
pub fn workflow_from_template(
    vault: &mut Session,
    app: &AppHandle,
    input: WorkflowFromTemplateInput,
) -> kopek_base::Result<SavedWorkflow> {
    let locale = if crate::scheduler::russian(app) {
        "ru"
    } else {
        "en"
    };
    records::workflow_from_template(vault, &input.template_id, &input.params, locale, now_secs())
}

#[ipc(write)]
pub fn save_workflow_test(
    vault: &mut Session,
    input: SaveWorkflowTestInput,
) -> kopek_base::Result<Workflow> {
    records::save_workflow_test(vault, &input.workflow_id, input.test)
}

#[ipc(write)]
pub fn delete_workflow_test(
    vault: &mut Session,
    input: DeleteWorkflowTestInput,
) -> kopek_base::Result<Workflow> {
    records::delete_workflow_test(vault, &input.workflow_id, &input.test_id)
}

/// Every test of a workflow by emulation; nothing is written.
#[ipc(read)]
pub fn run_workflow_tests(
    vault: &Session,
    app: &AppHandle,
    id: String,
) -> kopek_base::Result<Vec<WorkflowTestResult>> {
    runs::run_workflow_tests(vault, &id, now_secs(), &current_zone(app))
}

ipc_commands!(workflows_commands, WORKFLOWS_NAMES, commands::workflows: [workflow_node_catalog, validate_workflow, list_workflows, get_workflow, save_workflow, save_workflow_draft, discard_workflow_draft, set_workflow_active, delete_workflow, restore_workflow_version, dry_run_workflow, run_workflow_now, run_workflow_as_of, catch_up_workflow, book_skipped_run, missed_workflow_occurrences, taken_workflow_days, undo_backdated_runs, list_workflow_runs, list_workflow_queue, confirm_workflow_queued, discard_workflow_queued, list_workflow_waits, answer_workflow_wait, list_workflow_vars, set_workflow_var, delete_workflow_var, export_workflow, import_workflow, preview_workflow_import, workflow_templates, workflow_from_template, save_workflow_test, delete_workflow_test, run_workflow_tests]);

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::Ordering;

    use super::*;
    use crate::ipc::run::VaultHost;

    #[derive(Clone)]
    struct TestHost(Arc<AppState>);

    impl VaultHost for TestHost {
        fn app_state(&self) -> &AppState {
            &self.0
        }
    }

    fn locked_host() -> TestHost {
        TestHost(Arc::new(AppState::new()))
    }

    #[tokio::test]
    async fn a_pilot_read_command_refuses_a_locked_vault() {
        let error = __ipc_run_list_workflows(locked_host()).await.unwrap_err();
        assert_eq!(error.code(), "REQUIRES_UNLOCK");
    }

    /// The pilot writes carry no sandbox gate (automations run on the demo
    /// data): in the sandbox the command reaches the vault check instead of
    /// being refused with `SANDBOX`.
    #[tokio::test]
    async fn a_pilot_write_command_has_no_sandbox_gate() {
        let host = locked_host();
        host.0.sandbox.store(true, Ordering::SeqCst);
        let input = DeleteWorkflowTestInput {
            workflow_id: String::new(),
            test_id: String::new(),
        };
        let error = __ipc_run_delete_workflow_test(host, input)
            .await
            .unwrap_err();
        assert_eq!(error.code(), "REQUIRES_UNLOCK");
    }
}
