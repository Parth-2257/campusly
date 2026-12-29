import { expect, type Page } from '@playwright/test';

export const E2E_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'Campusly@123';

export const E2E_ACCOUNTS = {
  ADMIN: 'admin@campusly.local',
  TEACHER: 'anita.sharma@campusly.local',
  STUDENT: 'aarav.patel@campusly.local',
  STUDENT_2: 'meera.nair@campusly.local',
  WARDEN: 'warden@campusly.local',
  COUNSELLOR: 'counsellor@campusly.local',
} as const;

export async function loginViaUi(page: Page, email: string, password: string = E2E_PASSWORD) {
  await page.goto('/profile');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible({ timeout: 15_000 });
}

export async function logoutViaUi(page: Page) {
  await page.goto('/profile');
  const signOutBtn = page.getByRole('button', { name: /sign out/i });
  if (await signOutBtn.isVisible()) {
    await signOutBtn.click();
  }
  await expect(page.locator('input[type="email"]')).toBeVisible({ timeout: 10_000 });
}
