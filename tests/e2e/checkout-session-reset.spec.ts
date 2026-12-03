import { expect, test } from '@playwright/test';

const MOCK_BUYER_USER = {
  id: 'usr-buyer-cycle-b',
  email: 'buyer@aru.app',
  firstName: 'Ada',
  lastName: 'Okafor',
  username: 'ada',
  type: 'BUYER',
  phoneNumber: '+2348030000000',
  isEmailVerified: true,
};

const MOCK_CART = {
  items: [
    {
      id: 'cart-item-1',
      productId: 'prod-1',
      quantity: 1,
      selectedSize: 'M',
      selectedColor: 'Black',
      itemTotal: 12000,
      brand: { id: 'brand-1', name: 'Amara Atelier', currency: 'NGN' },
      product: {
        id: 'prod-1',
        name: 'Aso Oke Jacket',
        price: 12000,
        isOnSale: false,
        effectivePrice: 12000,
        sizes: ['M'],
        colors: ['Black'],
        totalStock: 10,
        thumbnail: '',
      },
    },
  ],
  subtotal: 12000,
  itemCount: 1,
  totalQuantity: 1,
  currency: 'NGN',
};

test.describe('Cycle B Checkout Session Reset E2E (B.02)', () => {
  test('rotates idempotencyKey after 409 Conflict and after shipping address changes in headless Chromium', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const capturedInits: Array<{
      idempotencyKey: string;
      shippingState: string;
    }> = [];

    await page.addInitScript((user) => {
      window.localStorage.setItem(
        'aru.consent',
        JSON.stringify({
          version: 1,
          decidedAt: new Date().toISOString(),
          analytics: false,
          thirdPartySignIn: false,
        }),
      );
      window.localStorage.setItem('ARU_ACCESS_TOKEN', 'mock-buyer-jwt');
      window.localStorage.setItem('ARU_USER', JSON.stringify(user));
      window.localStorage.setItem('WIEZ_ACCESS_TOKEN', 'mock-buyer-jwt');
      window.localStorage.setItem('WIEZ_USER', JSON.stringify(user));
    }, MOCK_BUYER_USER);

    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = req.url();
      const resourceType = req.resourceType();
      const isViteAsset =
        url.startsWith('http://127.0.0.1:5175/') &&
        (url.includes('/src/') ||
          url.includes('/node_modules/') ||
          url.includes('/@') ||
          url.includes('/boot/') ||
          url.includes('/fonts/'));

      if (!['xhr', 'fetch'].includes(resourceType) || isViteAsset) {
        await route.continue();
        return;
      }

      const method = req.method();

      if (url.includes('/auth/refresh')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              accessToken: 'mock-buyer-jwt',
              user: MOCK_BUYER_USER,
            },
          }),
        });
        return;
      }
      if (url.includes('/auth/profile')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { user: MOCK_BUYER_USER } }),
        });
        return;
      }
      if (url.includes('/store/cart') || url.endsWith('/cart')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: MOCK_CART }),
        });
        return;
      }
      if (url.includes('/bag/count')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { standardQuantity: 1, customLineCount: 0, combinedCount: 1 },
          }),
        });
        return;
      }
      if (url.includes('/custom-orders/checkout-bag')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { items: [], total: 0 } }),
        });
        return;
      }
      if (url.includes('/payment/policy')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              paystack: {
                customCardEntryEnabled: false,
                cardholderNameMatchMode: 'soft',
                validationSessionRequired: false,
              },
              savedMethods: {
                canonicalEnabled: true,
              },
            },
          }),
        });
        return;
      }
      if (url.includes('/payment/saved-cards')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: [] }),
        });
        return;
      }
      if (url.includes('/legal/')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              documents: [
                { key: 'PAYMENT_POLICY', version: '1.0' },
                { key: 'TERMS_OF_SERVICE', version: '1.0' },
                { key: 'PRIVACY_POLICY', version: '1.0' },
                { key: 'BUYER_PROTECTION_POLICY', version: '1.0' },
              ],
            },
          }),
        });
        return;
      }
      if (url.includes('/orders/my')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { items: [], total: 0 } }),
        });
        return;
      }
      if (url.includes('/store/status')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              hasStore: false,
              isLive: false,
              isEmailVerified: true,
              isProfileComplete: true,
              store: null,
              profileMissingFields: [],
            },
          }),
        });
        return;
      }
      if (url.includes('/notifications')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { count: 0, items: [] } }),
        });
        return;
      }
      if (url.includes('/auth/security/sessions')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: [] }),
        });
        return;
      }
      if (url.includes('/payment/initialize-unified') && method === 'POST') {
        const body = req.postDataJSON() as Record<string, any>;
        capturedInits.push({
          idempotencyKey: String(body?.idempotencyKey ?? ''),
          shippingState: String(body?.shippingAddress?.state ?? ''),
        });
        const callIndex = capturedInits.length;
        if (callIndex === 1) {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              message:
                'Payment attempt was already initialized with a different checkout state.',
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              paymentAttemptId: `attempt-${callIndex}`,
              checkoutSessionId: `session-${callIndex}`,
              reference: `TH-UC-e2e-${callIndex}`,
              gateway: 'PAYSTACK',
              providerMode: 'live',
              paymentMethod: 'PAYSTACK',
              status: 'FAILED',
              currency: 'NGN',
              settlementCurrency: 'NGN',
              settlementAmount: callIndex === 2 ? 14500 : 15500,
              failureReason: 'Simulated retry stay-on-page outcome',
            },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    });

    await page.goto('/checkout', { waitUntil: 'domcontentloaded', timeout: 60000 });

    const skipSizingBtn = page.getByRole('button', { name: /I'd rather not say/i });
    if (await skipSizingBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
      await skipSizingBtn.click();
    }

    const firstNameInput = page.locator('input[autocomplete="given-name"]');
    await expect(firstNameInput).toBeVisible({ timeout: 25000 });
    await firstNameInput.fill('Ada');
    await page.locator('input[autocomplete="family-name"]').fill('Okafor');
    await page.getByPlaceholder('e.g. 12 Admiralty Way').fill('12 Admiralty Way');
    await page.getByPlaceholder('e.g. Lekki').fill('Lekki');

    await page.getByRole('button', { name: /^State/i }).click();
    await page.getByRole('option', { name: 'Lagos', exact: true }).click();
    await page.getByPlaceholder('080XXXXXXXX').fill('08030000000');

    await page.getByRole('button', { name: /Continue to Payment/i }).click();

    await page.getByText('Card payment', { exact: true }).click();
    await page.getByLabel(/I confirm these payment details are correct/i).check();

    // Attempt 1 -> backend returns 409 Conflict
    await page.getByRole('button', { name: /Add new card securely/i }).click();
    await expect.poll(() => capturedInits.length).toBe(1);

    // Attempt 2 after 409 Conflict -> must send a newly generated idempotencyKey
    await page.getByRole('button', { name: /Add new card securely/i }).click();
    await expect.poll(() => capturedInits.length).toBe(2);
    expect(capturedInits[1].idempotencyKey).toBeTruthy();
    expect(capturedInits[1].idempotencyKey).not.toBe(capturedInits[0].idempotencyKey);
    expect(capturedInits[1].shippingState).toBe('Lagos');

    // Navigate back to shipping and change state Lagos -> FCT
    await page.getByRole('button', { name: /Back to shipping/i }).click();
    await page.getByRole('button', { name: /^State/i }).click();
    await page.getByRole('option', { name: 'FCT', exact: true }).click();
    await page.getByRole('button', { name: /Continue to Payment/i }).click();

    // Attempt 3 after shipping state mutation -> must send another fresh idempotencyKey
    await page.getByRole('button', { name: /Add new card securely/i }).click();
    await expect.poll(() => capturedInits.length).toBe(3);
    expect(capturedInits[2].idempotencyKey).toBeTruthy();
    expect(capturedInits[2].idempotencyKey).not.toBe(capturedInits[1].idempotencyKey);
    expect(capturedInits[2].shippingState).toBe('FCT');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });
});
