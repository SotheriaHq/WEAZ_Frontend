import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PayoutRequestFlow from "./PayoutRequestFlow";

const fixture = vi.hoisted(() => ({
  wallet: vi.fn(), request: vi.fn(), confirm: vi.fn(),
}));
vi.mock("@/api/StoreApi", () => ({ getStoreWallet: fixture.wallet }));
vi.mock("@/api/BrandApi", () => ({
  brandApi: { requestPayout: fixture.request, confirmPayoutRequest: fixture.confirm },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// Only the shared shell is stubbed. The actual PayoutConfirmDialog is mounted.
vi.mock("@/components/ui/Modal", () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

describe("payout request emailed-code confirmation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fixture.wallet.mockResolvedValue({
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
    fixture.request.mockResolvedValue({
      amount: 5000, emailHint: "fixture@example.invalid",
      expiresInSeconds: 600, resendAfterSeconds: 20,
    });
  });

  it("requires the actual code screen and a successful mocked confirmation before showing submitted", async () => {
    fixture.confirm.mockRejectedValueOnce({ response: { data: { message: "Fixture code rejected" } } })
      .mockResolvedValueOnce({});
    const onSubmitted = vi.fn();
    render(<MemoryRouter><PayoutRequestFlow open brandId="fixture-brand" onClose={vi.fn()} onSubmitted={onSubmitted} /></MemoryRouter>);

    const amount = await screen.findByRole("textbox", { name: "Payout amount" });
    fireEvent.change(amount, { target: { value: "4999" } });
    expect(screen.getByRole("button", { name: "Review payout" })).toBeDisabled();
    fireEvent.change(amount, { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Review payout" }));
    expect(screen.getByText("Fixture Bank • ******1234")).toBeVisible();
    expect(fixture.request).not.toHaveBeenCalled();
    expect(fixture.confirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const dialog = await screen.findByRole("dialog", { name: "Confirm this payout" });
    // The actual confirmation enters from opacity 0; mounted is not yet visible.
    await waitFor(() => expect(dialog).toBeVisible(), { timeout: 5000 });
    expect(screen.getByText("fixture@example.invalid")).toBeVisible();
    expect(fixture.request).toHaveBeenCalledExactlyOnceWith("fixture-brand", 5000);
    const code = screen.getByRole("textbox", { name: "Confirmation code" });
    const release = screen.getByRole("button", { name: "Release payout" });
    fireEvent.change(code, { target: { value: "12a" } });
    expect(code).toHaveValue("12");
    expect(release).toBeDisabled();
    expect(fixture.confirm).not.toHaveBeenCalled();

    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(release);
    const rejection = await screen.findByRole("alert");
    await waitFor(() => expect(rejection).toBeVisible(), { timeout: 5000 });
    expect(rejection).toHaveTextContent("Fixture code rejected");
    expect(code).toHaveValue("");
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(screen.queryByText("Payout requested")).not.toBeInTheDocument();
    expect(fixture.confirm).toHaveBeenCalledExactlyOnceWith("fixture-brand", "123456");

    fireEvent.change(code, { target: { value: "654321" } });
    fireEvent.click(release);
    expect(await screen.findByText("Payout requested")).toBeVisible();
    expect(screen.getByText(/waiting for ARU/)).toBeVisible();
    expect(screen.getByRole("link", { name: "View payout history" })).toHaveAttribute("href", "/store/payouts");
    expect(fixture.confirm.mock.calls).toEqual([["fixture-brand", "123456"], ["fixture-brand", "654321"]]);
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1));
  }, 15000);
});
