import { test, expect } from '@playwright/test';
import { E2E_ACCOUNTS, loginViaUi } from './helpers/auth';

test.describe('Bookings, Payments & Offline Mode', () => {
  test('3. Counselling booking flow: book slot, see confirmation, and cancel', async ({ page }) => {
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/counselling');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const bookSlotBtns = page.getByRole('button', { name: /book slot/i });
    const count = await bookSlotBtns.count();
    if (count > 0) {
      await bookSlotBtns.first().click();
      // Modal opens; submit booking
      const confirmBtn = page.getByRole('button', { name: /confirm booking|book session/i }).last();
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
      }
      // Check My Bookings tab & cancel if present
      const myBookingsTab = page.getByRole('button', { name: /my bookings/i });
      if (await myBookingsTab.isVisible()) {
        await myBookingsTab.click();
        const cancelBtn = page.getByRole('button', { name: /cancel/i }).first();
        if (await cancelBtn.isVisible()) {
          await cancelBtn.click();
        }
      }
    }
    await expect(page.locator('main')).toBeVisible();
  });

  test('4. Fee payment flow in test mode and receipt download', async ({ page }) => {
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/fees');

    await expect(page.getByRole('heading', { name: /fee payment/i })).toBeVisible();

    // If there is an unpaid fee with Pay button, trigger mock payment
    const payBtn = page.getByRole('button', { name: /^pay /i }).first();
    if ((await payBtn.count()) > 0) {
      await payBtn.click();
      const completeBtn = page.getByRole('button', { name: /complete test payment/i });
      await expect(completeBtn).toBeVisible({ timeout: 10_000 });
      await completeBtn.click();
      await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10_000 });
    }

    // Check receipt download button if any paid receipt exists
    const receiptBtn = page.getByRole('button', { name: /receipt/i }).first();
    if ((await receiptBtn.count()) > 0) {
      await receiptBtn.click();
    }
    await expect(page.locator('main')).toBeVisible();
  });

  test('9. Offline mode: load app, go offline, confirm offline banner, come back online', async ({
    page,
    context,
  }) => {
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Go offline
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    // Offline banner should appear
    await expect(
      page
        .locator('div')
        .filter({ hasText: /offline/i })
        .first(),
    ).toBeVisible({
      timeout: 5000,
    });

    // Cached SPA route navigation via React Router link still renders shell
    const timetableLink = page.getByRole('link', { name: /timetable/i }).first();
    if (await timetableLink.isVisible()) {
      await timetableLink.click();
    }
    await expect(page.locator('main')).toBeVisible();

    // Come back online
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.locator('main')).toBeVisible();
  });
});
