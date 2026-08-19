use anchor_lang::prelude::*;

#[error_code]
pub enum SessionError {
    #[msg("Only the session owner can perform this action.")]
    Unauthorized,
    #[msg("Session has already been revoked.")]
    AlreadyRevoked,
    #[msg("Session must be revoked before it can be closed.")]
    NotRevoked,
}
