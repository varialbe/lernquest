import { expect, test, type Page } from '@playwright/test';
import { apiPath, gotoApp } from './helpers.ts';

type Choice = { id: string; text: string };
type Question = { id: string; type: string; options: Choice[]; correct: string[]; slider?: { answer: number } };

async function clickChoice(page: Page, id: string, text: string) {
  const labeledChoice = page.getByRole('button', { name: text, exact: true });
  if (await labeledChoice.count()) {
    await labeledChoice.click();
    return;
  }
  const choice = page.getByRole('main').locator(`[data-option-id="${id}"]`);
  try {
    await choice.click({ timeout: 5000 });
    return;
  } catch {
    // Nach „Weiter“ kann die nächste Frage-ID vor ihrer animierten Antwortliste erscheinen.
  }
  if (id === 'true' || id === 'false') {
    const truthChoice = page.getByRole('main').getByRole('button', { name: id === 'true' ? /^(Wahr|True)$/ : /^(Falsch|False)$/ });
    if (await truthChoice.count()) return truthChoice.click();
  }
  throw new Error(`Antwortoption ${id} (${text}) wurde nicht gefunden.`);
}

async function answerLevelQuestion(page: Page, question: Question) {
  const check = page.getByRole('button', { name: /^(Prüfen|Check)$/ });
  await expect(check).toBeVisible();
  if (question.type === 'estimate') {
    const slider = page.getByRole('slider', { name: /Schätzwert|Estimate/ });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
  } else {
    const showAnswers = page.getByRole('button', { name: /Antworten anzeigen|Show answers/ });
    if (await showAnswers.isVisible().catch(() => false)) await showAnswers.click();
    for (const id of question.correct) {
      const option = question.options.find((item) => item.id === id);
      if (!option) throw new Error(`Korrekte Antwort ${id} fehlt in den Level-Daten.`);
      await clickChoice(page, id, option.text);
    }
  }
  await expect(check).toBeEnabled();
  await check.click();
  await page.getByRole('button', { name: /^(Weiter|Continue)$/ }).click();
  await expect(page.getByRole('main')).not.toHaveAttribute('data-question-id', question.id);
}

async function answerExamQuestion(page: Page) {
  const slider = page.getByRole('slider', { name: /Schätzwert|Estimate/ });
  if (await slider.count()) {
    await slider.focus();
    await page.keyboard.press('ArrowRight');
  } else {
    const showAnswers = page.getByRole('button', { name: /Antworten anzeigen|Show answers/ });
    if (await showAnswers.isVisible().catch(() => false)) await showAnswers.click();
    const buttons = page.getByRole('main').locator('button[data-option-id]');
    let selected = false;
    if (await buttons.count()) {
      await buttons.first().click();
      selected = true;
    }
    if (!selected) {
      const truthChoice = page.getByRole('main').getByRole('button', { name: /^(Wahr|Falsch|True|False)$/ }).first();
      if (await truthChoice.count()) {
        await truthChoice.click();
        selected = true;
      }
    }
    if (!selected) throw new Error('Keine auswählbare Antwort für die Klausurfrage gefunden.');
  }
  await page.getByRole('button', { name: /^(Weiter|Abgeben|Continue|Submit)$/ }).click();
}

test('registration, login, learning, cards, exam, settings and logout', async ({ page }) => {
  const id = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const account = {
    username: `lq_e2e_${id}`,
    email: `lq-e2e-${id}@example.invalid`,
    password: `LqE2e-${id}!`,
    displayName: `E2E ${id.slice(-6)}`,
  };

  await page.addInitScript(() => localStorage.setItem('lq.muted', '1'));
  await gotoApp(page, '/register');
  await page.getByLabel('Benutzername').fill(account.username);
  await page.getByLabel('E-Mail').fill(account.email);
  await page.getByLabel('Anzeigename').fill(account.displayName);
  await page.getByRole('textbox', { name: /Passwort.*Mindestens 8 Zeichen/ }).fill(account.password);
  await page.getByRole('button', { name: 'Weiter zur Pet-Auswahl' }).click();
  const pets = page.getByRole('button', { name: /Pet auswählen:/ });
  await expect(pets).toHaveCount(3);
  await pets.nth(1).click();
  await expect(pets.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('checkbox', { name: /Datenschutzerklärung/ }).check();
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByRole('heading', { name: /Guten Morgen|Guten Tag|Guten Abend|Good morning|Good afternoon|Good evening/ })).toBeVisible({ timeout: 20_000 });

  let token = await page.evaluate(() => localStorage.getItem('lq.token'));
  expect(token).toBeTruthy();
  let headers = { authorization: `Bearer ${token}` };
  const registeredMe = await (await page.request.get(apiPath('/api/me'), { headers })).json();
  expect(registeredMe.user.username).toBe(account.username);
  expect(registeredMe.pets).toHaveLength(1);
  expect(registeredMe.settings.activePet).toBeTruthy();

  const signOut = async () => {
    page.once('dialog', (dialog) => void dialog.accept());
    await gotoApp(page, '/einstellungen');
    await page.getByRole('button', { name: /^(Abmelden|Sign out)$/ }).click();
    await expect(page.getByRole('heading', { name: /Willkommen zurück|Welcome back/ })).toBeVisible();
  };
  await signOut();

  await page.getByLabel(/Benutzername oder E-Mail|Username or email/).fill(account.username);
  await page.getByLabel('Passwort').fill(account.password);
  await page.getByRole('button', { name: /^(Anmelden|Sign in)$/ }).click();
  await expect(page.getByRole('heading', { name: /Guten Morgen|Guten Tag|Guten Abend|Good morning|Good afternoon|Good evening/ })).toBeVisible({ timeout: 20_000 });
  token = await page.evaluate(() => localStorage.getItem('lq.token'));
  expect(token).toBeTruthy();
  headers = { authorization: `Bearer ${token}` };

  const path = await (await page.request.get(apiPath('/api/path'), { headers })).json();
  const openLevel = path.modules.flatMap((module: any) => module.units.flatMap((unit: any) => unit.levels)).find((level: any) => level.status === 'open');
  expect(openLevel, 'Das frisch registrierte Konto hat kein offenes Level.').toBeTruthy();
  const levelResponse = await page.request.get(apiPath(`/api/levels/${openLevel.id}`), { headers });
  expect(levelResponse.ok()).toBeTruthy();
  const level = await levelResponse.json();
  await gotoApp(page, `/level/${openLevel.id}`);
  for (let attempt = 0; attempt < (level.questions as Question[]).length * 3; attempt++) {
    if (await page.getByRole('heading', { name: /geschafft|Perfekt|completed|perfect/i }).count()) break;
    const currentId = await page.getByRole('main').getAttribute('data-question-id');
    const question = (level.questions as Question[]).find((item) => item.id === currentId);
    if (!question) throw new Error(`Aktuelle Level-Frage ${currentId ?? '(ohne ID)'} fehlt in der API-Antwort.`);
    await answerLevelQuestion(page, question);
  }
  await expect(page.getByRole('heading', { name: /geschafft|Perfekt|completed|perfect/i })).toBeVisible({ timeout: 20_000 });

  await gotoApp(page, '/karten?m=DS');
  const startCards = page.getByRole('button', { name: /Runde mit \d+ Karten starten|Start a round with \d+ cards/ });
  await expect(startCards).toBeVisible();
  await startCards.click();
  await expect(page.getByRole('group', { name: /Karte \d+ von \d+|Card \d+ of \d+/ })).toBeVisible();
  await page.getByRole('button', { name: /Karte umdrehen|Flip card/ }).click();
  await expect(page.getByRole('button', { name: /Gewusst|Got it/ })).toBeVisible();
  await page.getByRole('button', { name: /Gewusst|Got it/ }).click();

  await gotoApp(page, '/klausur?m=DS');
  await expect(page.getByRole('heading', { name: /Klausur vorbereiten|Prepare exam/ })).toBeVisible();
  await page.getByRole('button', { name: /Kurztest 10 Fragen|Quick test 10 questions/ }).click();
  await page.getByRole('button', { name: /Klausur starten|Start exam/ }).click();
  await expect(page.getByText(/Frage 1\//)).toBeVisible();
  for (let index = 0; index < 40; index++) {
    if (!(await page.getByText(/Frage \d+\//).count())) break;
    await answerExamQuestion(page);
  }
  await expect(page.getByText('Klausur-Check', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Bestanden|Noch nicht bestanden/)).toBeVisible();

  await gotoApp(page, '/einstellungen');
  const displayName = page.getByLabel('Anzeigename');
  await displayName.fill(`${account.displayName} geändert`);
  const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/settings') && response.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  expect((await saved).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByLabel('Anzeigename')).toHaveValue(`${account.displayName} geändert`);

  const language = page.getByRole('combobox', { name: /Sprache|Language/ });
  await language.selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.reload();
  await expect(language).toHaveValue('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
