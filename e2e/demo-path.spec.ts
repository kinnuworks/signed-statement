// The demo path against the real Sign-Speak API: one accusation, from the paper to the signed reply.
// It answers one line, not three, because every minute of a live call costs credits.
import { expect, test } from '@playwright/test';

test('a worker answers a line in ASL, fixes a name, hands it over, and the reply is signed back', async ({ page, browser }) => {
  await page.goto('/answer');
  await page.getByRole('button', { name: 'Open the example' }).click();
  await expect(page.getByText('No statement taken.')).toHaveCount(3, { timeout: 30_000 });

  await page.getByRole('button', { name: 'Start the example' }).click();
  // The example asks about the first line by itself. This test wants the third, which has a name in it.
  await page.getByRole('button', { name: 'Stop' }).click({ timeout: 40_000 });
  await page.getByRole('button', { name: 'Answer this' }).nth(2).click();
  await expect(page.getByText('Is this what you said?')).toBeVisible({ timeout: 75_000 });
  await expect(page.locator('.said')).toHaveCount(0); // nothing is on the page before a yes
  await expect(page.getByRole('button', { name: 'Watch it signed first' })).toBeDisabled(); // and no yes before it is signed back

  // The sample names Maria, which a signed reading often spells another way. Fix that one word.
  const name = page.locator('.fact.name').first();
  await expect(name).toBeVisible();
  const read = (await name.innerText()).trim();
  if (read !== 'Maria') {
    await name.click();
    await page.getByLabel('The right word').fill('Maria');
    await page.getByRole('button', { name: 'Change it' }).click();
  }
  await expect(page.locator('.now .words')).toContainText('Maria');

  await page.getByRole('button', { name: 'Yes, put it on the page' }).click();
  await expect(page.locator('.said, .doubt')).toHaveCount(1);
  if (read !== 'Maria') await expect(page.getByText(`The machine read “${read}”. The signer corrected that to “Maria”.`)).toBeVisible();
  await expect(page.getByText('No statement taken.')).toHaveCount(2);
  await expect(page.getByText('second time')).toHaveCount(0, { timeout: 45_000 });

  // Whatever the second reading made of it, settle it the way a worker would.
  if (await page.locator('div.doubt > button').count()) {
    await page.locator('div.doubt > button').first().click();
    await page.getByRole('button', { name: 'Yes, put it on the page' }).click();
  }
  for (const form of await page.locator('form.names').all()) await form.getByRole('button').click();

  await page.getByRole('button', { name: 'Hand it over' }).click();
  await page.getByRole('button', { name: 'Make my link' }).click();
  const link = await page.getByLabel('Your private link').inputValue({ timeout: 20_000 });

  const employer = await (await browser.newContext()).newPage();
  await employer.goto(link);
  await expect(employer.getByRole('heading', { name: 'Renee Carter’s signed statement' })).toBeVisible({ timeout: 20_000 });
  await expect(employer.locator('.said')).toHaveCount(1);
  await expect(employer.locator('.answer video')).toHaveCount(1);
  await employer.getByLabel('Your reply').fill('Thank you, Renee. Let us talk about it.');
  await employer.getByLabel('Interpreter').selectOption('booked');
  await employer.getByLabel('Your name and role').fill('Paul, shift supervisor');
  await employer.getByRole('button', { name: 'Send the reply' }).click();
  await expect(employer.getByText('Your reply was sent')).toBeVisible();

  const worker = await page.context().newPage();
  await worker.goto(link);
  await worker.getByRole('button', { name: 'Sign it to me' }).click();
  await expect(worker.getByRole('button', { name: 'Signing…' })).toBeVisible({ timeout: 40_000 });

  // Taking it back closes the link for everyone.
  await page.getByRole('button', { name: 'Take it back and delete it' }).click();
  await expect(page.getByText('Deleted. The link no longer opens.')).toBeVisible({ timeout: 15_000 });
  await employer.reload();
  await expect(employer.getByRole('alert').filter({ hasText: 'Nothing opens here' })).toBeVisible({ timeout: 15_000 });
});
