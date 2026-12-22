const BrandSettlementNoteFlag = () => (
  <section aria-labelledby="store-financial-terms-heading" className="space-y-2 rounded-xl bg-[color:var(--surface-secondary)] p-3">
    <h4 id="store-financial-terms-heading" className="text-sm font-bold text-[color:var(--text-primary)]">
      Settlement &amp; refunds
    </h4>
    <ul className="space-y-1 text-xs leading-relaxed text-[color:var(--text-secondary)]">
      <li>• Gross payments less commission are released to you at order milestones.</li>
      <li>• ARU pays owed refunds immediately. Released amounts become brand debt; payouts pause until recovered from next earnings, oldest first. You’ll be notified and must confirm before new custom orders while debt remains.</li>
    </ul>
    <details className="rounded-md">
      <summary className="cursor-pointer rounded-sm text-xs font-semibold text-[color:var(--brand-primary-strong)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-primary)] dark:text-[color:var(--brand-primary)]">
        Read full settlement and refund details
      </summary>
      <div className="mt-2 space-y-2 text-xs leading-relaxed text-[color:var(--text-secondary)]">
        <p>Customer payments are recorded gross. ARU retains platform commission, and your net balance releases into payouts as each order milestone is completed.</p>
        <p>When a shopper is owed a refund, ARU pays them immediately — they never wait for you to be in funds. If that order had already been released to you, the amount becomes a balance you owe us: your account can go negative, payouts pause until it clears, and we recover it from your next orders, oldest first. You will be told every time, and you will have to confirm it before accepting a new custom order while a balance is outstanding.</p>
        <a href="/seller-terms" className="inline-block rounded-sm font-semibold text-[color:var(--brand-primary-strong)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-primary)] dark:text-[color:var(--brand-primary)]">Seller Terms §8.2</a>
      </div>
    </details>
  </section>
);

export default BrandSettlementNoteFlag;
