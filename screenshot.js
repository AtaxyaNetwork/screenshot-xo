import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const OUT_DIR = 'screenshots';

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
  viewport: { width: 1920, height: 1080 },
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
    const name = path.replace(/^\/?#?\/?/, '').replace(/[^\w-]+/g, '-') || 'home';
    const file = `${OUT_DIR}/${name}-${colorScheme}.png`;
    await page.screenshot({ path: file, fullPage: true });
    console.log(`${path} -> ${file}`);
  }
}

await browser.close();
