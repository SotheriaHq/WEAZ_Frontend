import type { StorePaymentAccountSummary } from "@/api/StoreApi";

export const PAYOUT_MINIMUM_NGN = 5000;

export type PayoutDestinationReadiness =
  { ready: true } | { ready: false; title: string; message: string };

/**
 * Whether the saved bank account can receive a payout transfer. The server
 * refuses a request until the account is active and Paystack holds an active
 * transfer recipient for it, so the screens say the same thing up front.
 */
export function payoutDestinationReadiness(
  account?: Pick<
    StorePaymentAccountSummary,
    "status" | "transferRecipientCode" | "transferRecipientActive"
  > | null,
): PayoutDestinationReadiness {
  if (!account) {
    return {
      ready: false,
      title: "Add a payout bank account",
      message:
        "Add the bank account ARU should pay you into, then request your payout.",
    };
  }
  if (String(account.status || "").toUpperCase() !== "ACTIVE") {
    return {
      ready: false,
      title: "Finish your payout bank account",
      message:
        "Your payout account is not active yet. Confirm your bank details in payout settings.",
    };
  }
  if (!account.transferRecipientCode || !account.transferRecipientActive) {
    return {
      ready: false,
      title: "Bank account not set up for transfers yet",
      message:
        "Your bank account is saved, but it is not set up to receive transfers yet. Open payout settings and press Resync account to finish.",
    };
  }
  return { ready: true };
}
