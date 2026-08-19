use anchor_lang::prelude::*;

/// Authorization record for a session (burner) key that luuup's keeper is
/// allowed to sign actions with on the owner's behalf. The session key is
/// also the SPL delegate on the owner's own token account, approved for up
/// to `budget` — funds stay in the owner's wallet and the keeper pulls only
/// what a single execution needs, when it needs it. This account never
/// holds funds itself.
#[account]
#[derive(InitSpace)]
pub struct Session {
    pub owner: Pubkey,
    pub session_pubkey: Pubkey,
    pub allowed_actions: u8,
    pub expiry: i64,
    pub revoked: bool,
    pub budget: u64,
    pub bump: u8,
}
