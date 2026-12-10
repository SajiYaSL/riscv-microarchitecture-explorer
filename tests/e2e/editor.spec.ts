import {test, expect} from '@playwright/test';
import {openWorkspace} from './helpers';

test('keyboard completion inserts instructions and cursor help explains tokens', async ({page}) => {
  await openWorkspace(page);
  const editor = page.getByLabel('RISC-V assembly code');
  await editor.fill('AD');
  await editor.press('End');
  await editor.press('Control+Space');
  const listbox = page.getByRole('listbox', {name: 'Assembly completions'});
  await expect(listbox).toBeVisible();
  await expect(listbox.getByRole('option', {name: /^ADD\b/})).toHaveAttribute('aria-selected', 'true');
  await editor.press('ArrowDown');
  await expect(listbox.getByRole('option', {name: /^ADDI\b/})).toHaveAttribute('aria-selected', 'true');
  await editor.press('Enter');
  await expect(editor).toHaveValue('ADDI');
  await expect(listbox).toBeHidden();
  await editor.press('End');
  await editor.press('ArrowLeft');
  await editor.press('ArrowRight');
  await expect(page.locator('.assembly-help')).toHaveText('Add a signed 12-bit immediate to rs1.');
});

test('pointer help explains registers and aliases', async ({page}) => {
  await openWorkspace(page);
  const editor = page.getByLabel('RISC-V assembly code');
  await editor.fill('ADDI a0, x0, 1');
  const point = await editor.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const context = document.createElement('canvas').getContext('2d')!;
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const charWidth = context.measureText('M').width;
    return {
      x: rect.left + parseFloat(style.paddingLeft) + charWidth * 5.5,
      y: rect.top + parseFloat(style.paddingTop) + 13,
    };
  });
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('.assembly-help')).toHaveText('ABI alias for x10.');
});

test('label references jump to definitions with the keyboard', async ({page}) => {
  await openWorkspace(page);
  const editor = page.getByLabel('RISC-V assembly code');
  await editor.fill('loop: ADDI x1,x0,1\nBEQ x1,x0,loop');
  await editor.press('End');
  await editor.press('Control+Enter');
  await expect(editor).toBeFocused();
  expect(
    await editor.evaluate(element => {
      const textarea = element as HTMLTextAreaElement;
      return [textarea.selectionStart, textarea.selectionEnd];
    }),
  ).toEqual([0, 4]);
});

test('assembly errors highlight the line and offending token', async ({page}) => {
  await openWorkspace(page);
  const editor = page.getByLabel('RISC-V assembly code');
  await editor.fill('ADDI x1,x0,9999');
  await expect(page.getByRole('alert')).toContainText('Line 1, column 12: ADDI immediate must fit signed 12 bits');
  await expect(page.locator('.error-line').first()).toBeVisible();
  await expect(page.locator('.error-token').first()).toHaveText('9999');
});
