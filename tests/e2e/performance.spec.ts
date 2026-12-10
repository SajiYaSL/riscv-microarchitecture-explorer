import {test, expect} from '@playwright/test';
import {openWorkspace} from './helpers';

test('shows snapshot-derived cycle breakdowns and instruction latency', async ({page}) => {
  await openWorkspace(page, {route: '/performance'});
  await expect(page.getByRole('heading', {name: 'Where the cycles went'}).first()).toBeVisible();
  await expect(page.locator('.architecture-comparison .cycle-breakdown')).toHaveCount(2);
  await expect(page.locator('.cycle-panel .cycle-segment').first()).toBeVisible();
  await expect(page.locator('.latency-panel table tbody tr').first()).toBeVisible();
  await expect(page.locator('.latency-panel')).toContainText('Longest lifecycle');
});
test('lets the latency table page through a longer program', async ({page}) => {
  await openWorkspace(page);
  await page.getByLabel('Example program').selectOption('Sum 1 to 5');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByRole('link', {name: 'Performance Lab'}).click();
  const latencyPanel = page.locator('.latency-panel'),
    next = latencyPanel.getByRole('button', {name: 'Next instructions'});
  await expect(next).toBeVisible();
  await next.click();
  await expect(latencyPanel.locator('.table-pagination')).toContainText('2 /');
});
test('charts expose keyboard-readable samples without opening the data table', async ({page}) => {
  await openWorkspace(page, {route: '/performance'});
  const panel = page
      .locator('.performance-charts .panel')
      .filter({has: page.getByRole('heading', {name: 'Queue occupancy', exact: true})})
      .first(),
    chart = panel.locator('.chart-svg');
  await chart.focus();
  await expect(chart).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(panel.locator('.sr-only[aria-live="polite"]')).toContainText('cycle');
  await page.keyboard.press('End');
  await expect(panel.locator('.sr-only[aria-live="polite"]')).toContainText('cycle');
});
