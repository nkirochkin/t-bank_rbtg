import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().startsWith('http://127.0.0.1:4173/')) errors.push(response.status() + ' ' + response.url());
  });

  await page.goto('http://127.0.0.1:4173/');
  await page.getByRole('heading', { name: 'Куда поедем?' }).waitFor();
  await page.getByRole('button', { name: 'Конференция' }).click();
  await page.getByRole('button', { name: 'Собрать поездку' }).click();
  await page.getByRole('heading', { name: 'Поездка в Казань собрана' }).waitFor();
  await page.getByRole('checkbox', { name: 'Ознакомлен с условиями командировки' }).check();
  await page.getByRole('button', { name: 'Отправить на согласование' }).click();
  await page.getByRole('heading', { name: 'Проверьте и отправьте' }).waitFor();
  await page.getByRole('button', { name: 'Отправить на согласование' }).click();
  await page.getByRole('link', { name: 'Ирина' }).click();
  await page.getByRole('heading', { name: 'Поездка Антона в Казань' }).waitFor();
  await page.getByText('Конференция', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Согласовать поездку', exact: true }).click();
  await page.getByRole('link', { name: 'Антон' }).click();
  await page.getByRole('heading', { name: 'Поездка согласована', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Изменить даты поездки' }).click();
  await page.getByRole('button', { name: 'Отправить запрос' }).click();
  await page.getByRole('link', { name: 'Ирина' }).click();
  await page.getByRole('button', { name: 'Согласовать перенос' }).click();
  await page.getByRole('link', { name: 'Антон' }).click();
  await page.getByRole('heading', { name: 'Даты перенесли', exact: true }).waitFor();
  assert.match(await page.locator('.itinerary-total').innerText(), /27\s000\s₽/u);
  await page.getByRole('link', { name: 'Мои поездки' }).click();
  await page.getByRole('heading', { name: 'Санкт-Петербург' }).waitFor();
  await page.getByText('3–5 декабря, конференция', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('3–5 декабря, конференция', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Правила', exact: true }).click();
  await page.getByRole('heading', { name: 'Правила поездок' }).waitFor();
  assert.equal(await page.getByRole('table').count(), 2);

  await page.getByRole('link', { name: 'Новая поездка', exact: true }).click();
  assert.equal(await page.locator('.hero-flight').count(), 0);
  await page.getByRole('button', { name: /^Даты / }).click();
  await page.getByRole('button', { name: '6 декабря 2026 г.', exact: true }).click();
  await page.getByRole('button', { name: '9 декабря 2026 г.', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить даты' }).click();
  await page.getByRole('button', { name: 'Собрать поездку' }).click();
  await page.getByRole('heading', { name: 'Поездка в Казань собрана' }).waitFor();
  await page.getByText('6–9 декабря, встреча с командой', { exact: true }).waitFor();
  assert.match(await page.locator('.summary-price').innerText(), /30\s700\s₽/u);
  const terms = page.getByRole('button', { name: /^Условия командировки/ });
  await terms.click();
  assert.equal(await terms.getAttribute('aria-expanded'), 'true');
  await terms.click();
  assert.equal(await terms.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('.ticket').count(), 2);
  assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'), '/favicon.svg');
  await page.getByRole('link', { name: 'Заменить', exact: true }).click();
  await page.getByRole('heading', { name: 'Выберите отель' }).waitFor();
  const map = page.getByRole('region', { name: 'Карта отелей рядом с офисом' });
  const walkingTime = map.getByRole('combobox', { name: 'Время пешком от офиса' });
  await walkingTime.waitFor();
  assert.equal(await walkingTime.inputValue(), '10');
  const outline = map.locator('.walking-zone');
  const tenMinutes = await outline.getAttribute('d');
  assert.ok(tenMinutes.length > 30);
  await walkingTime.selectOption('5');
  assert.notEqual(await outline.getAttribute('d'), tenMinutes);
  await walkingTime.selectOption('10');
  const originalOutline = await outline.getAttribute('d');
  await map.getByRole('button', { name: 'Приблизить карту' }).click();
  await page.waitForFunction((initial) => document.querySelector('.walking-zone')?.getAttribute('d') !== initial, originalOutline);
  await map.getByRole('button', { name: 'Вернуться к отелям' }).click();
  const originalRoute = await map.locator('.walking-route').getAttribute('d');
  await map.getByRole('button', { name: /^Татарстан, 3/ }).click();
  assert.equal(await map.getByRole('button', { name: /^Татарстан, 3/ }).getAttribute('aria-pressed'), 'true');
  assert.notEqual(await map.locator('.walking-route').getAttribute('d'), originalRoute);
  assert.match(page.url(), /\/hotels$/u);
  const hotel = page.locator('.hotel-selected').filter({ hasText: 'Татарстан' });
  await hotel.waitFor();
  await hotel.getByRole('button', { name: 'Выбрать', exact: true }).click();
  await page.getByRole('heading', { name: 'Поездка в Казань собрана' }).waitFor();
  await page.getByRole('checkbox', { name: 'Ознакомлен с условиями командировки' }).check();
  await page.getByRole('button', { name: 'Отправить на согласование' }).click();
  await page.getByRole('heading', { name: 'Проверьте и отправьте' }).waitFor();
  await page.getByRole('button', { name: 'Отправить на согласование' }).click();
  await page.getByRole('heading', { name: 'На согласовании' }).waitFor();
  await page.getByRole('heading', { name: 'Вы в поездке' }).waitFor({ timeout: 8000 });
  assert.match(page.url(), /\/in-trip$/u);
  assert.equal(await page.getByText('№ К-2412').count(), 0);
  await page.getByRole('button', { name: 'Билеты', exact: true }).click();
  await page.getByRole('dialog', { name: 'Билеты' }).waitFor();
  assert.equal(await page.locator('dialog .ticket').count(), 2);
  await page.keyboard.press('Escape');
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    for (const path of ['/', '/trip', '/review', '/hotels', '/in-trip', '/trips', '/rules']) {
      await page.goto('http://127.0.0.1:4173' + path);
      await page.locator('main').waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, path + ' overflows by ' + overflow + ' px at ' + width + ' px');
    }
  }
  assert.deepEqual(errors, []);
  console.log('Employee, manager, approval and date-change screens verified.');
} finally {
  await browser.close();
}
