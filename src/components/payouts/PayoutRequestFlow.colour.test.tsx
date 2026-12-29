import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PayoutRequestFlow from "./PayoutRequestFlow";

const fixture = vi.hoisted(() => ({
  getWallet: vi.fn(),
  requestPayout: vi.fn(),
}));
vi.mock("@/api/StoreApi", () => ({ getStoreWallet: fixture.getWallet }));
vi.mock("@/api/BrandApi", () => ({ brandApi: { requestPayout: fixture.requestPayout } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/Modal", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/payouts/PayoutConfirmDialog", () => ({
  default: ({ onConfirmed }: { onConfirmed: () => void }) => (
    <button type="button" onClick={onConfirmed}>Confirm fixture</button>
  ),
}));

const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(amount);

describe("payout request monetary presentation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fixture.getWallet.mockResolvedValue({
      currency: "NGN",
      summary: { availableForPayout: 10000 },
      paymentAccount: {
        status: "ACTIVE",
        transferRecipientCode: "synthetic-recipient",
        transferRecipientActive: true,
        bankName: "Fixture Bank",
        maskedAccountNumber: "******1234",
      },
    });
    fixture.requestPayout.mockResolvedValue({ amount: 5000, emailHint: "test@example.invalid" });
  });

  it("styles available, preview including zero fee, and submitted figures without styling labels", async () => {
    const onSubmitted = vi.fn();
    render(<MemoryRouter><PayoutRequestFlow open brandId="fixture" onClose={vi.fn()} onSubmitted={onSubmitted} /></MemoryRouter>);

    const available = await screen.findByText("Available to pay out:");
    expect(available.querySelector("strong")).toHaveTextContent(money(10000));
    expect(available.querySelector("strong")).toHaveClass("font-bold", "text-primary");
    expect(available).not.toHaveClass("text-primary");

    fireEvent.change(screen.getByRole("textbox", { name: "Payout amount" }), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Review payout" }));

    for (const [label, value] of [["Amount", 5000], ["Fee", 0], ["You receive", 5000]] as const) {
      const term = screen.getByText(label, { selector: "dt" });
      expect(term).not.toHaveClass("text-primary");
      expect(term.nextElementSibling).toHaveTextContent(money(value));
      expect(term.nextElementSibling).toHaveClass("font-bold", "text-primary", "tabular-nums");
    }
    expect(fixture.requestPayout).not.toHaveBeenCalled();

    // Both the request and confirmation are fully synthetic; no transport or email.
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm fixture" }));
    expect(await screen.findByText(money(5000), { selector: "span" })).toHaveClass("font-bold", "text-primary");
    expect(screen.getByText(/waiting for ARU/)).not.toHaveClass("text-primary");
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1));
    expect(fixture.requestPayout).toHaveBeenCalledExactlyOnceWith("fixture", 5000);
  });
});
