const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');

const cases = [
  [
    "src/components/FeaturedGalleryModal.tsx",
    "handleViewItem(item)"
  ],
  [
    "src/components/collections/DraftExpiryComponents.tsx",
    "onClick={onEdit}"
  ],
  [
    "src/components/collections/PriceChangePreviewModal.tsx",
    "onClick={handleConfirm}"
  ],
  [
    "src/components/messaging/OrderMessagesPanel.tsx",
    "void handleSend()"
  ],
  [
    "src/components/payments/SaveCardForm.tsx",
    "void submit()"
  ],
  [
    "src/components/store/BrandWalletPanel.tsx",
    "onClick={() => setFlowOpen(true)}"
  ],
  [
    "src/pages/orders/MyOrders.tsx",
    "navigate('/custom-orders/new')"
  ],
  [
    "src/pages/admin/AdminCustomOrderDetailPage.tsx",
    "Send notice"
  ]
];

for (const [file, marker] of cases) {
  test(`${file}: ${marker} uses the canonical brand tone`, () => {
    const buttons = fs.readFileSync(file, 'utf8').match(/<button\b[\s\S]*?<\/button>/g) ?? [];
    const matches = buttons.filter((button) => button.includes(marker));
    assert.ok(matches.some((button) => button.includes('wiez-lg-surface') &&
      button.includes('wiez-lg-interactive') && button.includes('wiez-lg-tone-brand') &&
      !/\bbg-(?:slate-900|gray-900|black)\b/.test(button)));
  });
}
