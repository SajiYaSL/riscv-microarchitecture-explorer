import {test, expect} from '@playwright/test';
import {openWorkspace} from './helpers';

test('load-use stall opens a keyboard-accessible dependency explanation', async ({page}) => {
  await openWorkspace(page);
  await page.getByLabel('Example program').selectOption('Load-Use Hazard');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByRole('radio', {name: 'In-order', exact: true}).click();
  await page.getByRole('tab', {name: 'Timeline', exact: true}).click();
  const stall = page.getByRole('button', {name: /Load-use RAW on x3/}).first();
  await expect(stall).toBeVisible();
  await stall.focus();
  await page.keyboard.press('Enter');
  const panel = page.locator('.timeline-explanation');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading')).toContainText('stalled');
  await expect(panel).toContainText('Load-use RAW on x3');
  await expect(panel.getByText('producer', {exact: true})).toBeVisible();
  await expect(panel.getByText('consumer', {exact: true})).toBeVisible();
  await expect(page.locator('.timeline-row.chain-producer')).toBeVisible();
  await expect(page.locator('.timeline-row.chain-consumer')).toBeVisible();
});

test('mispredicted squash links to the redirecting branch', async ({page}) => {
  await openWorkspace(page);
  await page.getByLabel('Example program').selectOption('Branch Prediction');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByRole('radio', {name: 'Out-of-order', exact: true}).click();
  await page.getByRole('tab', {name: 'Timeline', exact: true}).click();
  const squash = page.getByRole('button', {name: /: Squash/}).first();
  await expect(squash).toBeVisible();
  await squash.click();
  const panel = page.locator('.timeline-explanation');
  await expect(panel).toContainText('Mispredict:');
  await expect(panel.getByText('redirect', {exact: true})).toBeVisible();
  await expect(panel.getByText('squashed', {exact: true}).first()).toBeVisible();
  await expect(page.locator('.timeline-row.chain-redirect')).toBeVisible();
});
