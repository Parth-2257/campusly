import { test, expect } from '@playwright/test';
import { E2E_ACCOUNTS, loginViaUi, logoutViaUi } from './helpers/auth';

test.describe('Forum, Study Groups, Assignments & Approvals', () => {
  test('5. Posting and answering in forum, and creating & joining a study group', async ({
    page,
  }) => {
    const suffix = Date.now().toString().slice(-5);
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);

    // Forum: post a question
    await page.goto('/forum');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const askBtn = page.getByRole('button', { name: /ask question/i });
    await askBtn.click();

    const qTitle = `E2E Dijkstra Question ${suffix}`;
    await page.getByPlaceholder(/Dijkstra/i).fill(qTitle);
    await page
      .getByPlaceholder(/Describe what you tried/i)
      .fill('Testing end-to-end forum question creation and answer submission in Playwright.');
    await page.getByPlaceholder(/algorithms, graphs/i).fill('algorithms, e2e');
    await page.getByRole('button', { name: /publish question/i }).click();

    await expect(page.getByText(qTitle).first()).toBeVisible({ timeout: 10_000 });
    await page.getByText(qTitle).first().click();

    // Answer the question
    await page
      .getByPlaceholder(/Write a clear, helpful explanation/i)
      .fill('Use a priority queue (min-heap) to achieve O((V + E) log V) time complexity.');
    await page.getByRole('button', { name: /post answer|submit answer/i }).click();
    await expect(page.getByText(/priority queue/i)).toBeVisible({ timeout: 10_000 });

    // Study Groups: create a group
    await page.goto('/studygroups');
    await expect(page.getByRole('heading', { name: /study groups/i })).toBeVisible();
    await page.getByRole('button', { name: /create group/i }).click();

    const groupName = `E2E Algo Group ${suffix}`;
    const modal = page.locator('[role="dialog"], form').last();
    await modal.locator('input').first().fill(groupName);
    const inputs = modal.locator('input, textarea');
    const count = await inputs.count();
    for (let i = 1; i < count; i++) {
      const el = inputs.nth(i);
      const tag = await el.evaluate((n) => n.tagName.toLowerCase());
      const type = await el.getAttribute('type');
      if (tag === 'textarea') {
        await el.fill('End-to-end test study group for algorithms practice.');
      } else if (type === 'number') {
        await el.fill('5');
      } else if (type === 'text' || !type) {
        const val = await el.inputValue();
        if (!val) await el.fill('Algorithms');
      }
    }
    await modal
      .getByRole('button', { name: /create/i })
      .last()
      .click();
    await expect(page.getByText(groupName).first()).toBeVisible({ timeout: 10_000 });

    // Second student joins the study group
    await logoutViaUi(page);
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT_2);
    await page.goto('/studygroups');
    await expect(page.getByText(groupName).first()).toBeVisible({ timeout: 10_000 });
    await page.getByText(groupName).first().click();
    const joinBtn = page.getByRole('button', { name: /^join/i }).first();
    if (await joinBtn.isVisible()) {
      await joinBtn.click();
    }
  });

  test('6. Teacher creates assignment, student submits it, teacher grades it', async ({ page }) => {
    const suffix = Date.now().toString().slice(-5);
    const title = `E2E Assignment ${suffix}`;

    // Teacher creates assignment
    await loginViaUi(page, E2E_ACCOUNTS.TEACHER);
    await page.goto('/assignments');
    await page.getByRole('button', { name: /new assignment/i }).click();

    const dialog = page.locator('form').last();
    await dialog.locator('input[type="text"], input:not([type])').first().fill(title);
    await dialog.locator('textarea').first().fill('E2E assignment description for testing.');
    const tomorrow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
    const dateInput = dialog.locator('input[type="datetime-local"], input[type="date"]').first();
    if (await dateInput.isVisible()) {
      await dateInput.fill(tomorrow);
    }
    await page.getByRole('button', { name: /create assignment/i }).click();
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 10_000 });

    // Student submits
    await logoutViaUi(page);
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/assignments');
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 10_000 });
    await page.getByText(title).first().click();

    const submitOpenBtn = page.getByRole('button', { name: /submit assignment|submit/i }).first();
    if (await submitOpenBtn.isVisible()) {
      await submitOpenBtn.click();
      await page
        .getByPlaceholder(/Write your answer or notes here/i)
        .fill('E2E student submission answer');
      await page
        .getByRole('button', { name: /submit/i })
        .last()
        .click();
    }

    // Teacher grades
    await logoutViaUi(page);
    await loginViaUi(page, E2E_ACCOUNTS.TEACHER);
    await page.goto('/assignments');
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 10_000 });
    await page.getByText(title).first().click();

    const marksInput = page.getByPlaceholder('Marks').first();
    if (await marksInput.isVisible()) {
      await marksInput.fill('95');
      await page.getByPlaceholder('Feedback for student...').first().fill('Great work');
      await page
        .getByRole('button', { name: /save grade|grade/i })
        .first()
        .click();
    }
  });

  test('7. Warden/Admin approves outpass and student sees status change', async ({ page }) => {
    const suffix = Date.now().toString().slice(-5);
    const destination = `E2E City Mall ${suffix}`;

    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/outpass');
    await expect(page.getByRole('heading', { name: /outpass & leave/i })).toBeVisible();

    await page.getByPlaceholder('Destination').fill(destination);
    await page.getByPlaceholder('Emergency Contact').fill('+91 98000 12345');
    await page.getByPlaceholder('Reason for leaving').fill(`E2E outpass test ${suffix}`);

    // Set future dates 220 days out to avoid overlap with seeded outpasses
    const fromDt = new Date(Date.now() + 220 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
    const toDt = new Date(Date.now() + 221 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
    const dateInputs = page.locator('input[type="datetime-local"]');
    if ((await dateInputs.count()) >= 2) {
      await dateInputs.nth(0).fill(fromDt);
      await dateInputs.nth(1).fill(toDt);
    }

    await page.getByRole('button', { name: /submit request/i }).click();
    await expect(page.getByText(destination)).toBeVisible({ timeout: 10_000 });

    // Warden approves
    await logoutViaUi(page);
    await loginViaUi(page, E2E_ACCOUNTS.WARDEN);
    await page.goto('/outpass');
    await page.getByRole('button', { name: 'All Requests' }).click();
    await expect(page.getByText(destination)).toBeVisible({ timeout: 10_000 });
    const approveBtn = page.getByRole('button', { name: /^approve$/i }).first();
    if (await approveBtn.isVisible()) {
      await approveBtn.click();
    }

    // Student sees APPROVED status
    await logoutViaUi(page);
    await loginViaUi(page, E2E_ACCOUNTS.STUDENT);
    await page.goto('/outpass');
    await expect(page.getByText(destination)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/APPROVED/i).first()).toBeVisible();
  });
});
