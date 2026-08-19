use anchor_lang::prelude::*;

#[constant]
pub const SESSION_SEED: &[u8] = b"session";

/// Bitflags for Session.allowed_actions.
pub const ACTION_SWAP: u8 = 1;
pub const ACTION_REPAY: u8 = 1 << 1;
pub const ACTION_ROTATE_YIELD: u8 = 1 << 2;
pub const ACTION_TOP_UP: u8 = 1 << 3;
