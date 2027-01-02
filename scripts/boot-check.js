// Opens the built game in a real browser for 10 seconds. Any crash fails the check.
const { chromium } = require('playwright');
const { serve, BASE } = require('./serve');

const SECONDS = 10;

(async () => {
  const problems = [];
  const server = await serve(0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const page = await browser.newPage();

  page.on('pageerror', (e) => problems.push(`The game threw an error: ${e.stack || e}`));
  page.on('crash', () => problems.push('The browser tab crashed.'));
  page.on('response', (r) => {
    if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`Missing file: ${r.url().slice(origin.length)}`);
  });

  try {
    await page.goto(origin + BASE, { timeout: 30000 });
    await new Promise((done) => setTimeout(done, SECONDS * 1000));
    // A frozen game cannot answer this.
    await Promise.race([
      page.evaluate(() => 1),
      new Promise((_, fail) => setTimeout(() => fail(new Error('The game froze.')), 5000)),
    ]);
  } catch (e) {
    problems.push(e.message);
  }

  if (problems.length) {
    console.error(`Boot check FAILED:\n- ${[...new Set(problems)].join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Boot check passed: the game ran for ${SECONDS} seconds.`);
  process.exit(0);
})().catch((e) => {
  console.error(`Boot check FAILED: ${e.message}`);
  process.exit(1);
});
