import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { E2E_ACCOUNTS, loginViaUi, logoutViaUi } from './helpers/auth';

test.describe('Auth, Dashboard, i18n, Mobile & Accessibility @smoke', () => {
  test('1. Login, logout, protected view prompt, and session expiry', async ({ page }) => {
    // Unauthenticated user sees sign-in prompt in sidebar & /profile
    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /sign in to campusly/i })).toBeVisible();

    // Sign in as student
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await expect(page.getByRole('heading', { name: 'Aarav Patel' })).toBeVisible();

    // Simulate session expiry (invalid token + 401 from API)
    await page.evaluate(() => {
      localStorage.setItem('campusly_access_token', 'expired.invalid.token');
    });
    await page.goto('/timetable');
    // API returns 401; app stays stable and user can still navigate to /profile to sign out/in
    await expect(page.locator('main')).toBeVisible();

    // Re-login & logout cleanly
    await logoutViaUi(page);
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await logoutViaUi(page);
    await expect(page.getByRole('heading', { name: /sign in to campusly/i })).toBeVisible();
  });

  test('2. Student reads notices/notes, views timetable, and sees dashboard widgets @smoke', async ({
    page,
  }) => {
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);

    // Dashboard widgets
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('main h1, main h2').first()).toBeVisible();

    // Timetable page
    await page.goto('/timetable');
    await expect(page.locator('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Notes / Notices page
    await page.goto('/notes');
    await expect(page.locator('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('8. Language switch to Hindi and back to English renders layout cleanly @smoke', async ({
    page,
  }) => {
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/');

    const hindiBtn = page.getByRole('button', { name: 'हिन्दी' });
    const enBtn = page.getByRole('button', { name: 'EN', exact: true });

    await hindiBtn.click();
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();

    // Switch back to EN
    await enBtn.click();
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
  });

  test('10. Mobile viewport smoke test of main pages @smoke', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);

    for (const route of ['/', '/timetable', '/notes', '/forum']) {
      await page.goto(route);
      await expect(page.locator('main')).toBeVisible();
      // Mobile menu button should be visible on 390px viewport
      await expect(page.getByRole('button', { name: /open navigation/i })).toBeVisible();
    }
  });

  test('Axe accessibility audit has zero critical violations on main pages @smoke', async ({
    page,
  }) => {
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);

    for (const route of ['/', '/profile', '/timetable', '/notes', '/forum']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page }).analyze();
      const critical = results.violations.filter((v) => v.impact === 'critical');
      expect(critical, `Critical a11y violations on ${route}: ${JSON.stringify(critical)}`).toEqual(
        [],
      );
    }
  });
});
