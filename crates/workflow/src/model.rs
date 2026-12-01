//! What a workflow leaves in the vault; the types live in `kopek-model`.

pub use kopek_model::{
    GraphVersion, MAX_GRAPH_VERSIONS, MAX_WORKFLOW_RUNS, QueuedActions, RunOutcome, TestExpect,
    VarScope, WaitKind, Workflow, WorkflowRun, WorkflowState, WorkflowTest, WorkflowVar,
    WorkflowWait,
};
