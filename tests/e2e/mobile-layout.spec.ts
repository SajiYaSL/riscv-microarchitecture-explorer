import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {noPageOverflow, openWorkspace, settle} from './helpers';

test('mobile content puts the visualization immediately after the editor', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await openWorkspace(page);
  const top = (selector: string) => page.locator(selector).evaluate(element => element.getBoundingClientRect().top);
  expect(await top('.program-area')).toBeLessThan(await top('.visualization-area'));
  expect(await top('.visualization-area')).toBeLessThan(await top('.metrics-area'));
  expect(await top('.metrics-area')).toBeLessThan(await top('.inspector-area'));
});

test('small screens collapse metrics behind an accessible disclosure', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await openWorkspace(page);
  const summary = page.locator('.metrics-disclosure-summary'),
    strip = page.locator('.metrics-disclosure .kpi-strip');
  await expect(summary).toBeVisible();
  await expect(strip).toBeHidden();
  await summary.click();
  await expect(strip).toBeVisible();
  await expect(page.locator('.metrics-disclosure-preview')).toContainText('retired');
});

test('tablet layout keeps metrics open and reorders visualization before metrics', async ({page}) => {
  await page.setViewportSize({width: 760, height: 1000});
  await openWorkspace(page);
  const top = (selector: string) => page.locator(selector).evaluate(element => element.getBoundingClientRect().top);
  expect(await top('.visualization-area')).toBeLessThan(await top('.metrics-area'));
  await expect(page.locator('.metrics-disclosure-summary')).toBeHidden();
  await expect(page.locator('.metrics-disclosure .kpi-strip')).toBeVisible();
});

test('visualization tabs stay sticky and clear the fixed bottom bars', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await openWorkspace(page);
  await page.evaluate(() => {
    const tabs = document.querySelector('.visualization-panel .tab-list')!;
    window.scrollTo(0, window.scrollY + tabs.getBoundingClientRect().top + 160);
  });
  await expect
    .poll(() =>
      page
        .locator('.visualization-panel .tab-list')
        .evaluate(element => Math.round(element.getBoundingClientRect().top)),
    )
    .toBe(0);
  expect(
    await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom)),
  ).toBeGreaterThanOrEqual(160);
});

test('mobile explorer layouts pass axe without overflow', async ({page}) => {
  await page.setViewportSize({width: 320, height: 844});
  await openWorkspace(page);
  for (const [width, height] of [
    [320, 844],
    [390, 844],
    [760, 1000],
  ] as const) {
    await page.setViewportSize({width, height});
    await settle(page);
    await noPageOverflow(page);
    expect(
      (await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations,
      `width ${width}`,
    ).toEqual([]);
  }
});
