import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const OUT_DIR = 'screenshots-brasserie';
// 32" 4K monitor at 150% scaling: 2560x1440 CSS layout rendered at 1.5x,
// so images are 3840px wide (height grows with the page, see below)
const VIEWPORT = { width: 2560, height: 1440 };
const DEVICE_SCALE_FACTOR = 1.5;

const { XO_URL, XO_USER, XO_PASSWORD } = process.env;
if (!XO_URL || !XO_USER || !XO_PASSWORD) {
  console.error('Set XO_URL, XO_USER and XO_PASSWORD (in .env or the environment)');
  process.exit(1);
}

// Pool, host and VM to capture: set their UUIDs in .env. Pages of an
// object whose UUID is missing are skipped
const { XO_POOL_ID, XO_HOST_ID, XO_VM_ID } = process.env;
const objectPages = (type, id, tabs) => {
  if (!id) {
    console.warn(`XO_${type.toUpperCase()}_ID not set: skipping ${type} pages`);
    return [];
  }
  return tabs.map((tab) => `/#/${type}/${id}/${tab}`);
};

// Pages to capture, relative to XO_URL
const DEFAULT_PAGES = [
  '/#/dashboard',
  '/#/tasks',
  '/#/pools',
  '/#/hosts',
  '/#/vms',
  ...objectPages('pool', XO_POOL_ID, [
    'dashboard', 'stats', 'system', 'networks', 'storage', 'tasks', 'updates', 'hosts', 'vms',
  ]),
  ...objectPages('host', XO_HOST_ID, [
    'dashboard', 'console', 'stats', 'system', 'networks', 'storage', 'tasks', 'vms',
  ]),
  ...objectPages('vm', XO_VM_ID, [
    'dashboard', 'console', 'backups', 'stats', 'system', 'networks', 'vdis', 'snapshots', 'tasks',
  ]),
  '/#/admin/backup-and-replication/jobs',
  '/#/admin/backup-and-replication/archives/vms',
  '/#/admin/backup-and-replication/archives/xo-config',
  '/#/admin/backup-and-replication/archives/pool-metadata',
  '/#/admin/backup-and-replication/backup-repositories',
  '/#/admin/backup-and-replication/logs',
  '/#/admin/backup-and-replication/proxies',
  '/#/admin/v2v/migrate',
  '/#/admin/user-management/groups',
  '/#/admin/user-management/roles',
  '/#/admin/plugins',
  '/#/admin/settings/xoa',
];

// Command-line paths override the list above
// e.g. npm run screenshot -- /#/backups /#/tasks
const pages = process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_PAGES;

const browser = await chromium.launch();
const context = await browser.newContext({
  ignoreHTTPSErrors: true, // XO often runs with a self-signed cert
  viewport: VIEWPORT,
  deviceScaleFactor: DEVICE_SCALE_FACTOR,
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
    // Drop UUIDs, e.g. /#/pool/<uuid>/stats -> pool-stats
    const name = path
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '')
      .replace(/^\/?#?\/?/, '')
      .replace(/[^\w-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'home';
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
