import { type ElementHandle, type Frame, type Page } from 'puppeteer';

const CURRENT_PASSWORD_HINT = /old|current|curr|existing|נוכחית|ישנה|קודמת/i;

const PASSWORD_INPUTS_SELECTOR = [
  'input[type="password"]',
  'input[name*="pwd" i]',
  'input[name*="password" i]',
  'input[formcontrolname*="pwd" i]',
  'input[formcontrolname*="password" i]',
].join(', ');

/**
 * Decides whether a password input asks for the current (old) password, based on its attributes
 * (name, id, formcontrolname, aria-label, placeholder, autocomplete).
 */
export function isCurrentPasswordField(hint: string): boolean {
  return /current-password/i.test(hint) || CURRENT_PASSWORD_HINT.test(hint.replace(/new-password/gi, ''));
}

/**
 * Fills a change-password form: inputs that look like "current password" get the old password,
 * every other password input (new password, confirmation) gets the new password.
 * Returns the number of inputs that were filled with each value.
 */
export async function fillPasswordChangeForm(
  pageOrFrame: Page | Frame,
  formSelector: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ current: number; new: number }> {
  const selector = PASSWORD_INPUTS_SELECTOR.split(', ')
    .map(inputSelector => `${formSelector} ${inputSelector}`)
    .join(', ');
  const inputs = (await pageOrFrame.$$(selector)) as ElementHandle<HTMLInputElement>[];

  const filled = { current: 0, new: 0 };
  for (const input of inputs) {
    const hint = await input.evaluate(el =>
      [
        el.name,
        el.id,
        el.getAttribute('formcontrolname'),
        el.getAttribute('aria-label'),
        el.placeholder,
        el.getAttribute('autocomplete'),
      ]
        .filter(Boolean)
        .join(' '),
    );
    const isCurrent = isCurrentPasswordField(hint);

    await input.evaluate(el => {
      el.value = '';
    });
    await input.type(isCurrent ? currentPassword : newPassword);

    if (isCurrent) {
      filled.current += 1;
    } else {
      filled.new += 1;
    }
  }

  if (filled.new === 0) {
    throw new Error(`no new-password input found in "${formSelector}"`);
  }

  return filled;
}

/**
 * Submits a form by clicking its submit button, or by calling `requestSubmit()` when no button is found.
 */
export async function submitForm(pageOrFrame: Page | Frame, formSelector: string): Promise<void> {
  const button = await pageOrFrame.$(`${formSelector} button[type="submit"], ${formSelector} input[type="submit"]`);
  if (button) {
    await button.click();
    return;
  }
  await pageOrFrame.$eval(formSelector, form => (form as HTMLFormElement).requestSubmit());
}
