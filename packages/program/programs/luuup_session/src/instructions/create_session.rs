use anchor_lang::prelude::*;
use anchor_spl::token::{approve_checked, ApproveChecked, Mint, Token, TokenAccount};

use crate::constants::SESSION_SEED;
use crate::state::Session;

#[derive(Accounts)]
#[instruction(allowed_actions: u8, expiry: i64, budget: u64)]
pub struct CreateSession<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    /// The burner session keypair this session authorizes as an SPL
    /// delegate over the owner's own token account. It never signs this
    /// instruction; the owner is the one granting it spending authority.
    /// CHECK: only used as a pubkey reference for PDA seeds and the
    /// delegate authority, never read or written as account data.
    pub session_pubkey: UncheckedAccount<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + Session::INIT_SPACE,
        seeds = [SESSION_SEED, owner.key().as_ref(), session_pubkey.key().as_ref()],
        bump
    )]
    pub session: Account<'info, Session>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = owner,
    )]
    pub owner_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_session(
    ctx: Context<CreateSession>,
    allowed_actions: u8,
    expiry: i64,
    budget: u64,
) -> Result<()> {
    let session = &mut ctx.accounts.session;
    session.owner = ctx.accounts.owner.key();
    session.session_pubkey = ctx.accounts.session_pubkey.key();
    session.allowed_actions = allowed_actions;
    session.expiry = expiry;
    session.revoked = false;
    session.budget = budget;
    session.bump = ctx.bumps.session;

    // Delegates spending authority over the owner's OWN token account to
    // the session key, up to `budget`. Funds never leave the owner's
    // wallet at creation time; the keeper pulls only what a single
    // execution needs, when it needs it, via this delegate authority.
    let cpi_accounts = ApproveChecked {
        to: ctx.accounts.owner_token_account.to_account_info(),
        mint: ctx.accounts.mint.to_account_info(),
        delegate: ctx.accounts.session_pubkey.to_account_info(),
        authority: ctx.accounts.owner.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(ctx.accounts.token_program.key(), cpi_accounts);
    approve_checked(cpi_ctx, budget, ctx.accounts.mint.decimals)?;

    msg!(
        "Session created for owner {} delegating budget {} to {} with actions bitmask {}",
        session.owner,
        session.budget,
        session.session_pubkey,
        session.allowed_actions
    );

    Ok(())
}
