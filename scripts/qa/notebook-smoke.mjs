/** Notebook tab smoke: demo load, tab switch, chat without key, export with demo slides. */
export default async function run(page, ui) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.locator('#btn-demo').click();
  await page.waitForFunction(() => document.querySelector('#preview .plan-table, #preview table, #preview'));

  const notebookTab = page.locator('.tab[data-tab="notebook"]');
  await notebookTab.click();
  await page.waitForSelector('#notebook-panel:not([hidden])', { state: 'visible' });
  await page.waitForSelector('#notebook-chat-messages .notebook-message');

  const welcome = await page.locator('#notebook-chat-messages').innerText();
  const previewCount = await page.locator('#notebook-preview-count').innerText();

  await page.locator('#notebook-chat-input').fill('What are Monday objectives?');
  await page.locator('#notebook-btn-send').click();
  await page.waitForFunction(
    () => {
      const msgs = [...document.querySelectorAll('#notebook-chat-messages .notebook-message.assistant')];
      return msgs.some((el) => /API key|Gemini|Add your/i.test(el.innerText));
    },
    { timeout: 15000 }
  );

  await page.locator('.tab[data-tab="slides"]').click();
  await notebookTab.click();
  await page.waitForSelector('#notebook-chat-messages .notebook-message.user');

  const usersAfterSwitch = await page.locator('#notebook-chat-messages .notebook-message.user').count();
  const chatDupes = usersAfterSwitch > 1;

  await page.locator('#notebook-btn-export').click();
  await page.waitForTimeout(1500);

  return {
    welcomeHasNotebook: /Notebook|lesson plan/i.test(welcome),
    previewCount,
    usersAfterSwitch,
    chatDupes,
    consoleErrors: errors.filter((e) => !/illustration|canvas/i.test(e)),
  };
}