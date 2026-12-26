use serde::Serialize;
use serde_json::{json, Value};

pub(crate) type Result<T, E = CommandError> = std::result::Result<T, E>;

/// Error sent to the interface, which writes the sentence from the code and the parameters.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct CommandError {
    code: String,
    message: String,
    params: Value,
}

impl CommandError {
    pub(crate) fn new(code: &str, message: impl ToString) -> Self {
        CommandError { code: code.into(), message: message.to_string(), params: json!({}) }
    }

    pub(crate) fn with(self, params: Value) -> Self {
        CommandError { params, ..self }
    }
}

impl From<exileway_core::Error> for CommandError {
    fn from(error: exileway_core::Error) -> Self {
        CommandError::new(error.code(), &error).with(error.params())
    }
}

impl From<exileway_assistant::Error> for CommandError {
    fn from(error: exileway_assistant::Error) -> Self {
        CommandError::new(error.code(), &error).with(error.params())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn library_errors_keep_code_and_params() {
        let error = CommandError::from(exileway_core::Error::BuildNotFound("Mine".into()));
        assert_eq!(json!(error), json!({ "code": "build_not_found", "message": "build not found: Mine", "params": { "name": "Mine" } }));
    }
}
