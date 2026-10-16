import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const OUT_DIR = 'screenshots';
const VIEWPORT = { width: 1920, height: 1080 };

const { XO_URL, XO_USER, XO_PASSWORD } = process.env;
if (!XO_URL || !XO_USER || !XO_PASSWORD) {
  console.error('Set XO_URL, XO_USER and XO_PASSWORD (in .env or the environment)');
  process.exit(1);
}

// Pages to capture, relative to XO_URL
const DEFAULT_PAGES = [
  '/#/dashboard',
  '/#/pools',
  '/#/hosts',
  '/#/vms',
];

// Command-line paths override the list above
// e.g. npm run screenshot -- /#/backups /#/tasks
const pages = process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_PAGES;

const browser = await chromium.launch();
const context = await browser.newContext({
  ignoreHTTPSErrors: true, // XO often runs with a self-signed cert
  viewport: VIEWPORT,
});
await context.addInitScript(() => {
  // Skip the XO 6 "Welcome" popup shown on first connection
  localStorage.setItem('first-connection', 'false');
  // Follow the browser's color scheme, set below with emulateMedia
  localStorage.setItem('vueuse-color-scheme', 'auto');
});
const page = await context.newPage();

// Login
await page.goto(new URL('/signin', XO_URL).href);
await page.fill('input[name="username"]', XO_USER);
await page.fill('input[name="password"]', XO_PASSWORD);
await Promise.all([
  page.waitForURL((url) => !url.pathname.startsWith('/signin')),
  page.press('input[name="password"]', 'Enter'),
]);

// Screenshots, e.g. /#/vms -> screenshots/vms-light.png and screenshots/vms-dark.png
await mkdir(OUT_DIR, { recursive: true });
for (const colorScheme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme });
  for (const path of pages) {
    await page.goto(new URL(path, XO_URL).href);
    await page.waitForLoadState('networkidle');
    // Hash navigation doesn't reload the page: let the route render, then
    // wait for its loaders to go away
    await page.waitForTimeout(500);
    await page.waitForFunction(() => !document.querySelector('.ui-loader'));
    const name = path.replace(/^\/?#?\/?/, '').replace(/[^\w-]+/g, '-') || 'home';
    const file = `${OUT_DIR}/${name}-${colorScheme}.png`;
    // XO scrolls inside <main>, not the document, so fullPage alone only
    // captures the viewport: grow the viewport by the hidden overflow first
    const overflow = await page.evaluate(() =>
      Math.max(0, ...[...document.querySelectorAll('*')]
        .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY))
        .map((el) => el.scrollHeight - el.clientHeight)));
    await page.setViewportSize({ ...VIEWPORT, height: VIEWPORT.height + overflow });
    await page.screenshot({ path: file, fullPage: true });
    await page.setViewportSize(VIEWPORT);
    console.log(`${path} -> ${file}`);
  }
}

await browser.close();
