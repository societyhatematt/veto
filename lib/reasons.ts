export const REFUSAL_REASONS: Record<number, string> = {
  1: "vault is frozen",
  2: "session key is not allowed to buy",
  3: "session key has expired",
  4: "session nonce does not match",
  5: "buy signature has expired",
  6: "amount is over the max per buy",
  7: "amount would exceed the daily spend cap",
  8: "token is not on the allowlist",
  9: "router is not on the allowlist",
  10: "verdict is missing",
  11: "verdict has expired",
  12: "verdict signature is not from a registered signer",
  13: "verdict failed the token checks",
  14: "verdict does not match this vault or token",
  15: "vault balance is too low",
  16: "session signature is invalid",
};

export function refusalReason(code: number): string {
  return REFUSAL_REASONS[code] ?? `refusal code ${code}`;
}

export const PENDING_KINDS: Record<number, string> = {
  0: "none",
  1: "loosen rules",
  2: "large withdrawal",
  3: "backup key change",
  4: "owner recovery",
  5: "unfreeze",
};
