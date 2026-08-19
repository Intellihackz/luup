use anchor_lang::prelude::*;
use anchor_spl::token::{revoke, Revoke, Token, TokenAccount};

use crate::constants::SESSION_SEED;
use crate::error::SessionError;
use crate::state::Session;

#[derive(Accounts)]
pub struct RevokeSession<'info> {
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [SESSION_SEED, owner.key().as_ref(), session.session_pubkey.as_ref()],
        bump = session.bump,
        has_one = owner @ SessionError::Unauthorized,
    )]
    pub session: Account<'info, Session>,

    #[account(mut)]
    pub owner_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

/// Flips the revoked flag AND clears the SPL delegate on the owner's token
/// account in the same instruction — this is the real, immediate security
/// boundary: once this lands, the session key cannot pull another lamport,
/// full stop, independent of whether the keeper ever notices. Any wSOL
/// already sitting in the session's own token account from a pull that
/// didn't finish executing is swept back separately by the keeper.
pub fn handle_revoke_session(ctx: Context<RevokeSession>) -> Result<()> {
    let session = &mut ctx.accounts.session;
    require!(!session.revoked, SessionError::AlreadyRevoked);

    session.revoked = true;

    let cpi_accounts = Revoke {
        source: ctx.accounts.owner_token_account.to_account_info(),
        authority: ctx.accounts.owner.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(ctx.accounts.token_program.key(), cpi_accounts);
    revoke(cpi_ctx)?;

    msg!("Session revoked for {}", session.session_pubkey);
    Ok(())
}
