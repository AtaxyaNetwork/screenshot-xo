# screenshot-xo

Takes screenshots of [Xen Orchestra](https://xen-orchestra.com/) 6 pages, in light and dark mode, using Playwright.

## Setup

Requires Node.js 22.9+ (for `--env-file-if-exists`).

```bash
npm install
npx playwright install chromium
cp .env.example .env   # then fill in your XO URL and credentials
```

## Usage

```bash
npm run screenshot
```

Logs in, then captures each page listed in `DEFAULT_PAGES` in [screenshot.js](screenshot.js), saving them to `screenshots/`:

```
screenshots/dashboard-light.png  screenshots/dashboard-dark.png
screenshots/vms-light.png        screenshots/vms-dark.png
...
```

To capture other pages without editing the list, pass their paths:

```bash
npm run screenshot -- /#/backups /#/tasks
```

## Configuration

| Variable      | Description                         |
| ------------- | ----------------------------------- |
| `XO_URL`      | XO address, e.g. `https://xo.lan`   |
| `XO_USER`     | Username                            |
| `XO_PASSWORD` | Password                            |

Set them in `.env` (not committed) or in your environment.
