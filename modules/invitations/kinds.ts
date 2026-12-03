// What a send can be. Pure (no Mongoose), so the Invitations page and the model share it.

export const SEND_KINDS = ["invite", "reminder"] as const;
export type SendKind = (typeof SEND_KINDS)[number];

/** Why a send is paused: our own daily cap, or the email provider's allowance. */
export const PAUSE_REASONS = ["daily_cap", "provider_limit"] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];
