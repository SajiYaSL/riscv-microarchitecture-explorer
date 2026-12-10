import {test, expect} from '@playwright/test';
import {openWorkspace, settle} from './helpers';
import {EXAMPLES} from '../../src/engine/programs';

test('first-run choices and example execution work without a backend', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('radio', {name: /Explain as I go/}).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', {name: /Just the essentials/})).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', {name: 'Start exploring', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Explanations', exact: true})).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.program-status')).toContainText('Assembled');
  await settle(page);
  const examples = Object.keys(EXAMPLES);
  expect(examples).toHaveLength(11);
  for (const example of examples) {
    await page.getByLabel('Example program').selectOption(example);
    await expect(page.getByLabel('Example program')).toHaveValue(example);
    await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
    await page.getByRole('button', {name: 'Finish', exact: true}).click();
    await page.getByRole('link', {name: 'Performance Lab', exact: true}).click();
    await expect(page.getByText('Verified against interpreter', {exact: true})).toBeVisible();
    await page.getByRole('link', {name: 'CPU Explorer', exact: true}).click();
  }
  expect(errors).toEqual([]);
});

test('explanations progressively disclose hints without hiding visualization tools', async ({page}) => {
  await openWorkspace(page);
  const tabs = [
    'Datapath',
    'Timeline',
    'Reorder buffer',
    'Rename',
    'Scheduling',
    'Memory queue',
    'Performance',
    'Trace',
  ];
  const expectAllTabs = async () => {
    for (const name of tabs) await expect(page.getByRole('tab', {name: new RegExp(`^${name}( \\d+)?$`)})).toBeVisible();
  };
  await expectAllTabs();
  await expect(page.locator('.lesson-card')).toHaveAttribute('open', '');
  await expect(page.locator('.advanced-metrics')).not.toHaveAttribute('open', '');
  await page.getByRole('button', {name: 'Explanations', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Explanations', exact: true})).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.lesson-card')).not.toHaveAttribute('open', '');
  await expect(page.locator('.advanced-metrics')).toHaveAttribute('open', '');
  await expect(page.getByText('Prediction accuracy')).toBeVisible();
  await expectAllTabs();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rvmx-settings-v2')!));
  expect(saved).toMatchObject({explanations: false});
  expect(saved).not.toHaveProperty('experience');
  await page.reload();
  await expect(page.getByRole('button', {name: 'Explanations', exact: true})).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.lesson-card')).not.toHaveAttribute('open', '');
  await expectAllTabs();
  await page.getByRole('button', {name: 'Explanations', exact: true}).click();
  await expect(page.locator('.lesson-card')).toHaveAttribute('open', '');
  await expect(page.locator('.advanced-metrics')).not.toHaveAttribute('open', '');
  await expectAllTabs();
});

test('deep links restore cycle, tab, and instruction after reload', async ({page}) => {
  await openWorkspace(page);
  for (let step = 0; step < 3; step++) await page.getByRole('button', {name: 'Next cycle'}).click();
  await page.getByRole('tab', {name: 'Timeline'}).click();
  await page.getByRole('button', {name: /Inspect instruction I1:/}).click();
  await expect(page.locator('.instruction-kicker')).toContainText('I1');
  const params = new URLSearchParams((await page.evaluate(() => location.hash)).split('?')[1]);
  expect(params.get('cycle')).toBe('3');
  expect(params.get('tab')).toBe('timeline');
  expect(params.get('ins')).toBe('0');
  await page.reload();
  await expect(page.locator('.clock-counter')).toContainText('Cycle 03');
  await expect(page.getByRole('tab', {name: 'Timeline'})).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.instruction-kicker')).toContainText('I1');
  await page.goto('/#/explorer?cycle=99999&ins=99999&tab=bogus');
  await expect(page.locator('.clock-counter')).toContainText('Cycle 16');
  await expect(page.getByRole('tab', {name: 'Datapath'})).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.instruction-kicker')).toContainText('I5');
});

test('configuration validates changes and preserves precise fault behavior', async ({page}) => {
  await openWorkspace(page);
  await page.getByRole('button', {name: 'Configure CPU', exact: true}).click();
  await page.getByRole('button', {name: /Wide More room/}).click();
  await page.getByRole('spinbutton', {name: 'Physical registers', exact: true}).fill('32');
  await expect(page.getByRole('button', {name: 'Apply & restart', exact: true})).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('physicalRegisters must be an integer');
  await page.getByRole('spinbutton', {name: 'Physical registers', exact: true}).fill('96');
  await page.getByRole('textbox', {name: 'Save these settings as a preset', exact: true}).fill('Wide experiment');
  await page.getByRole('button', {name: 'Save preset', exact: true}).click();
  await page.getByRole('button', {name: 'Apply & restart', exact: true}).click();
  await expect(page.locator('.clock-counter strong')).toHaveText('00');
  await page.getByLabel('RISC-V assembly code').fill('ADDI x1,x0,9\nSW x1,0(x0)\nLW x0,1(x0)\nSW x1,4(x0)');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByRole('button', {name: 'Finish', exact: true}).click();
  await expect(page.getByRole('alert')).toContainText('misaligned word load');
  await page.getByRole('link', {name: 'Performance Lab', exact: true}).click();
  await expect(page.getByText('Verified against interpreter', {exact: true})).toBeVisible();
});

test('drafts, loaded source, themes, routes, and compressed links survive reload', async ({
  page,
  browser,
  browserName,
}) => {
  // Firefox and WebKit do not support clipboard permissions; stub the write and read it back.
  const stubClipboard = browserName !== 'chromium';
  if (stubClipboard) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as Window & {__copiedLink?: string}).__copiedLink = text;
          },
        },
      });
    });
  }
  await openWorkspace(page);
  if (!stubClipboard) await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByLabel('RISC-V assembly code').fill('ADDI x1,x0,31');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByLabel('RISC-V assembly code').fill('ADDI x1,x0,');
  await page.reload();
  await expect(page.getByLabel('RISC-V assembly code')).toHaveValue('ADDI x1,x0,');
  await expect(page.getByRole('button', {name: 'Assemble / load', exact: true})).toBeDisabled();
  await page.getByRole('button', {name: 'Finish', exact: true}).click();
  await page.getByRole('tab', {name: 'Registers', exact: true}).click();
  await expect(page.getByRole('button', {name: /^Register x1, value 31/})).toBeVisible();
  await page.getByLabel('RISC-V assembly code').fill('ADDI x1,x0,31');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByLabel('Theme', {exact: true}).selectOption('light');
  await page.getByRole('link', {name: 'Performance Lab', exact: true}).click();
  await page.reload();
  await expect(page).toHaveURL(/#\/performance$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('link', {name: 'CPU Explorer', exact: true}).click();
  for (let step = 0; step < 3; step++) await page.getByRole('button', {name: 'Next cycle'}).click();
  await page.getByRole('tab', {name: 'Timeline'}).click();
  await page.getByRole('button', {name: /Inspect instruction I1:/}).click();
  await page.getByRole('button', {name: 'Share', exact: true}).click();
  await expect(page.getByText('Workspace link copied. Share your experiment.', {exact: true})).toBeVisible();
  const link = stubClipboard
    ? await page.evaluate(() => (window as Window & {__copiedLink?: string}).__copiedLink ?? '')
    : await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('?share=3z.');
  const context = await browser.newContext();
  const recipient = await context.newPage();
  try {
    await recipient.goto(link);
    await expect(recipient.getByText('Shared workspace loaded. Ready when you are.', {exact: true})).toBeVisible();
    await expect(recipient).toHaveURL(/#\/explorer\?cycle=3&tab=timeline&ins=0$/);
    await expect(recipient.locator('.clock-counter')).toContainText('Cycle 03');
    await expect(recipient.getByRole('tab', {name: 'Timeline'})).toHaveAttribute('aria-selected', 'true');
    await expect(recipient.locator('.instruction-kicker')).toContainText('I1');
    await recipient.getByRole('link', {name: 'CPU Explorer', exact: true}).click();
    await expect(recipient.getByLabel('RISC-V assembly code')).toHaveValue('ADDI x1,x0,31');
    await expect(recipient.getByRole('button', {name: 'Run simulation', exact: true})).toBeVisible();
  } finally {
    await context.close();
  }
});

test('learning stops playback and quizzes save progress with a runnable Try it action', async ({page}) => {
  await openWorkspace(page);
  await page.getByRole('button', {name: 'Run simulation', exact: true}).click();
  await page.getByRole('link', {name: 'Learning Center', exact: true}).click();
  await page.getByRole('link', {name: 'CPU Explorer', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Run simulation', exact: true})).toBeVisible();
  await page.goto('/#/learn/in-order');
  await page.getByRole('button', {name: 'Step', exact: true}).click();
  await expect(page.locator('.mini-processor-event')).not.toHaveText(
    'Advance a cycle to fetch your first instruction.',
  );
  await page.getByLabel('Program order', {exact: true}).check();
  await page.getByLabel('When a producer result is available before register writeback', {exact: true}).check();
  await page.getByRole('button', {name: 'Mark lesson complete', exact: true}).click();
  await page.reload();
  await expect(page.getByRole('button', {name: 'Lesson completed', exact: true})).toBeVisible();
  await page.getByRole('button', {name: /Try it in Explorer/}).click();
  await expect(page).toHaveURL(/#\/explorer$/);
  await expect(page.getByRole('radio', {name: 'In-order', exact: true})).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Example program')).toHaveValue('Data Forwarding');
});

test('blocked storage does not prevent assembly or execution', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage unavailable');
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', {name: 'Start exploring', exact: true}).click();
  await page.getByLabel('RISC-V assembly code').fill('ADDI x1,x0,7');
  await page.getByRole('button', {name: 'Assemble / load', exact: true}).click();
  await page.getByRole('button', {name: 'Finish', exact: true}).click();
  await page.getByRole('tab', {name: 'Registers', exact: true}).click();
  await expect(page.getByRole('button', {name: /^Register x1, value 7/})).toBeVisible();
});

test('mobile menu exposes commands and saved experiments without a keyboard', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await openWorkspace(page);
  await page.getByRole('button', {name: 'Open workspace menu', exact: true}).click();
  await page.getByRole('button', {name: 'Saved experiments', exact: true}).click();
  await expect(page.getByRole('dialog', {name: 'Your experiments', exact: true})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: 'Open workspace menu', exact: true}).click();
  await page.getByRole('button', {name: 'Command menu', exact: true}).click();
  await page.getByRole('combobox', {name: 'Search commands', exact: true}).fill('glossary');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('searchbox', {name: 'Search glossary', exact: true})).toBeVisible();
});
