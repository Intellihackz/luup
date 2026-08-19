pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("2UAVidhvXFxhxLUm7Su2EhyZGzscXXAb5nfgqEPpxfPr");

#[program]
pub mod luuup_session {
    use super::*;

    pub fn create_session(
        ctx: Context<CreateSession>,
        allowed_actions: u8,
        expiry: i64,
        budget: u64,
    ) -> Result<()> {
        crate::instructions::create_session::handle_create_session(
            ctx,
            allowed_actions,
            expiry,
            budget,
        )
    }

    pub fn revoke_session(ctx: Context<RevokeSession>) -> Result<()> {
        crate::instructions::revoke_session::handle_revoke_session(ctx)
    }

    pub fn close_session(ctx: Context<CloseSession>) -> Result<()> {
        crate::instructions::close_session::handle_close_session(ctx)
    }
}
