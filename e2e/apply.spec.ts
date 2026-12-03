import { expect, test } from '@playwright/test';

test('patient can apply and see offers', async ({ page }) => {
  await page.goto('/merchant/new-link');
  await page.fill('#firstName', 'Emma');
  await page.fill('#lastName', 'Playwright');
  await page.fill('#phone', '2125550142');
  await page.fill('#email', 'emma.playwright@example.com');
  await page.fill('#treatmentCost', '4500');
  await page.selectOption('#staffId', { index: 1 });
  await page.click('button[type=submit]');
  await page.waitForTimeout(2000);

  const link = await page.locator('code').textContent();
  await page.goto(link!);

  await page.fill('#code', '123456');
  await page.click('.btn');
  await page.waitForTimeout(2000);

  await page.fill('#dateOfBirth', '1990-06-15');
  await page.fill('#phone', '2125550142');
  await page.fill('#ssn', '123-45-6790');
  await page.fill('#annualIncome', '95000');
  await page.selectOption('#housingStatus', 'own');
  await page.fill('#street', '5 Hudson St');
  await page.fill('#city', 'New York');
  await page.fill('#state', 'NY');
  await page.fill('#zip', '10013');
  await page.locator('.consents input').nth(0).check();
  await page.locator('.consents input').nth(1).check();
  await page.locator('.consents input').nth(2).check();
  await page.click('.btn-large');
  await page.waitForTimeout(3000);

  await expect(page.locator('h1')).toContainText('Good news');
});
