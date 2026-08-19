use anchor_lang::prelude::*;

use crate::constants::SESSION_SEED;
use crate::error::SessionError;
use crate::state::Session;

#[derive(Accounts)]
pub struct CloseSession<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [SESSION_SEED, owner.key().as_ref(), session.session_pubkey.as_ref()],
        bump = session.bump,
        has_one = owner @ SessionError::Unauthorized,
        close = owner,
    )]
    pub session: Account<'info, Session>,
}

/// Reclaims the session PDA's rent once it's done its job. Only allowed
/// after revoke, so a live authorization record can never be closed out
/// from under a keeper that still expects to find it.
pub fn handle_close_session(ctx: Context<CloseSession>) -> Result<()> {
    require!(ctx.accounts.session.revoked, SessionError::NotRevoked);
    Ok(())
}
