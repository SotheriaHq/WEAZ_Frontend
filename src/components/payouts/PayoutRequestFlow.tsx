import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { brandApi, type PayoutChallenge } from "@/api/BrandApi";
import { getStoreWallet, type StoreWalletResponse } from "@/api/StoreApi";
import Modal from "@/components/ui/Modal";
import PayoutConfirmDialog from "@/components/payouts/PayoutConfirmDialog";
import {
  PAYOUT_ACCOUNT_SETTINGS_PATH,
  resolvePayoutAccountIssue,
} from "@/lib/payoutAccountIssue";
import {
  PAYOUT_MINIMUM_NGN,
  payoutDestinationReadiness,
} from "@/lib/payoutReadiness";

type Step = "loading" | "blocked" | "amount" | "preview" | "code" | "submitted";

const QUICK_AMOUNTS = [5000, 25000, 50000, 100000];

const formatMoney = (amount: number, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: currency || "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

export type PayoutRequestFlowProps = {
  open: boolean;
  brandId: string;
  onClose: () => void;
  /** Called after the emailed code is confirmed and the request is recorded. */
  onSubmitted?: () => void;
};

/**
 * One payout request flow for Studio Finance and Settings: amount, preview,
 * the emailed-code confirmation the server already requires, then a
 * submitted state. The authenticator step-up runs when the request is sent.
 */
const PayoutRequestFlow: React.FC<PayoutRequestFlowProps> = ({
  open,
  brandId,
  onClose,
  onSubmitted,
}) => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("loading");
  const [wallet, setWallet] = useState<StoreWalletResponse | null>(null);
  const [blocked, setBlocked] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [amountText, setAmountText] = useState("");
  const [sending, setSending] = useState(false);
  const [challenge, setChallenge] = useState<PayoutChallenge | null>(null);
  const [submittedAmount, setSubmittedAmount] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStep("loading");
    setAmountText("");
    setChallenge(null);
    setSubmittedAmount(null);
    setBlocked(null);
    void getStoreWallet()
      .then((payload) => {
        if (cancelled) return;
        setWallet(payload);
        const readiness = payoutDestinationReadiness(payload.paymentAccount);
        if (!readiness.ready) {
          setBlocked({ title: readiness.title, message: readiness.message });
          setStep("blocked");
          return;
        }
        if (
          Number(payload.summary.availableForPayout || 0) < PAYOUT_MINIMUM_NGN
        ) {
          setBlocked({
            title: "Not enough to pay out yet",
            message: `The minimum payout is ${formatMoney(PAYOUT_MINIMUM_NGN)}.`,
          });
          setStep("blocked");
          return;
        }
        setStep("amount");
      })
      .catch((error: any) => {
        if (cancelled) return;
        setBlocked({
          title: "Could not load your balance",
          message: error?.response?.data?.message || "Try again in a moment.",
        });
        setStep("blocked");
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const currency = wallet?.currency || "NGN";
  const available = Number(wallet?.summary.availableForPayout || 0);
  const account = wallet?.paymentAccount ?? null;
  const amount = Number(amountText.replace(/[^0-9.]/g, "")) || 0;

  const amountError = useMemo(() => {
    if (!amountText) return null;
    if (amount < PAYOUT_MINIMUM_NGN) {
      return `The minimum payout is ${formatMoney(PAYOUT_MINIMUM_NGN, currency)}.`;
    }
    if (amount > available) {
      return `You can pay out up to ${formatMoney(available, currency)}.`;
    }
    return null;
  }, [amount, amountText, available, currency]);

  const canContinue = Boolean(amountText) && !amountError;

  const sendRequest = async () => {
    setSending(true);
    try {
      const result = await brandApi.requestPayout(brandId, amount);
      setChallenge(result);
      setStep("code");
      toast.success(`Confirmation code sent to ${result.emailHint}`);
    } catch (error: any) {
      const issue = resolvePayoutAccountIssue(error);
      if (issue) {
        setBlocked({ title: issue.title, message: issue.message });
        setStep("blocked");
        return;
      }
      toast.error(error?.response?.data?.message || "Unable to request payout");
    } finally {
      setSending(false);
    }
  };

  const destinationLabel = account
    ? [account.bankName, account.maskedAccountNumber]
        .filter(Boolean)
        .join(" • ")
    : "—";

  if (step === "code") {
    return (
      <PayoutConfirmDialog
        open={open}
        brandId={brandId}
        challenge={challenge}
        onCancel={onClose}
        onConfirmed={() => {
          setSubmittedAmount(challenge?.amount ?? amount);
          setChallenge(null);
          setStep("submitted");
          onSubmitted?.();
        }}
        onResend={async () => {
          try {
            return await brandApi.requestPayout(brandId, amount);
          } catch (error: any) {
            toast.error(
              error?.response?.data?.message || "Could not send a new code.",
            );
            return null;
          }
        }}
      />
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Request payout">
      <div className="space-y-4 text-sm text-gray-700 dark:text-gray-200">
        {step === "loading" ? <p>Loading your balance…</p> : null}

        {step === "blocked" && blocked ? (
          <div className="space-y-3">
            <p className="font-semibold text-gray-900 dark:text-white">
              {blocked.title}
            </p>
            <p>{blocked.message}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Your balance stays where it is while you do this. Nothing is lost.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"
                onClick={() => {
                  onClose();
                  navigate(PAYOUT_ACCOUNT_SETTINGS_PATH);
                }}
              >
                Open payout settings
              </button>
              <button
                type="button"
                className="rounded-lg px-4 py-2 text-sm font-semibold"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </div>
        ) : null}

        {step === "amount" ? (
          <div className="space-y-3">
            <p>
              Available to pay out:{" "}
              <strong className="font-bold text-primary">{formatMoney(available, currency)}</strong>
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Quick amounts"
            >
              {QUICK_AMOUNTS.filter((value) => value <= available).map(
                (value) => (
                  <button
                    key={value}
                    type="button"
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                      amount === value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-gray-200 dark:border-white/10"
                    }`}
                    onClick={() => setAmountText(String(value))}
                  >
                    {formatMoney(value, currency)}
                  </button>
                ),
              )}
              <button
                type="button"
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  amount === available
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-gray-200 dark:border-white/10"
                }`}
                onClick={() => setAmountText(String(available))}
              >
                Max
              </button>
            </div>
            <label className="block">
              <span className="text-xs font-semibold">Amount</span>
              <input
                inputMode="decimal"
                aria-label="Payout amount"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                placeholder={`At least ${formatMoney(PAYOUT_MINIMUM_NGN, currency)}`}
                className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-black/20"
              />
            </label>
            {amountError ? (
              <p
                role="alert"
                className="text-xs text-rose-700 dark:text-rose-300"
              >
                {amountError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-4 py-2 font-semibold"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canContinue}
                className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50"
                onClick={() => setStep("preview")}
              >
                Review payout
              </button>
            </div>
          </div>
        ) : null}

        {step === "preview" ? (
          <div className="space-y-3">
            <dl className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-white/10">
              <div className="flex justify-between gap-3">
                <dt>Amount</dt>
                <dd className="font-bold text-primary tabular-nums">
                  {formatMoney(amount, currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Fee</dt>
                <dd className="font-bold text-primary tabular-nums">{formatMoney(0, currency)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>You receive</dt>
                <dd className="font-bold text-primary tabular-nums">
                  {formatMoney(amount, currency)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>To</dt>
                <dd className="text-right">{destinationLabel}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>When</dt>
                <dd className="text-right">
                  Sent to your bank after ARU approves the request
                </dd>
              </div>
            </dl>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Next, ARU confirms it is you, then emails you a code to finish the
              request.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg px-4 py-2 font-semibold"
                onClick={() => setStep("amount")}
              >
                Change amount
              </button>
              <button
                type="button"
                disabled={sending}
                className="rounded-lg bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50"
                onClick={() => void sendRequest()}
              >
                {sending ? "Sending…" : "Continue"}
              </button>
            </div>
          </div>
        ) : null}

        {step === "submitted" ? (
          <div className="space-y-3">
            <p className="font-semibold text-gray-900 dark:text-white">
              Payout requested
            </p>
            <p>
              <span className="font-bold text-primary">{formatMoney(submittedAmount ?? amount, currency)}</span> to{" "}
              {destinationLabel} is waiting for ARU&apos;s approval. You can
              follow it in your payout history.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/store/payouts"
                onClick={onClose}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"
              >
                View payout history
              </Link>
              <button
                type="button"
                className="rounded-lg px-4 py-2 text-sm font-semibold"
                onClick={onClose}
              >
                Done
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
};

export default PayoutRequestFlow;
