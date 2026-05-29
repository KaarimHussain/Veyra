import type { Page } from 'playwright';
import type { BrowserAction } from '../types/index.js';

export interface ActionResult {
  ok: boolean;
  summary: string;
  data?: string;
  screenshot?: string;
}

const MAX_EXTRACT_CHARS = 6000;

export async function executeAction(page: Page, action: BrowserAction): Promise<ActionResult> {
  switch (action.action) {
    case 'navigate': {
      await page.goto(action.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      return { ok: true, summary: `Navigated to ${action.url}`, screenshot: await safeScreenshot(page) };
    }

    case 'click': {
      await page.locator(action.selector).first().click({ timeout: 10000 });
      await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
      return { ok: true, summary: `Clicked ${action.selector}`, screenshot: await safeScreenshot(page) };
    }

    case 'type': {
      const loc = page.locator(action.selector).first();
      await loc.click({ timeout: 10000 });
      await loc.fill(action.text, { timeout: 10000 });
      if (action.submit) {
        await loc.press('Enter');
        await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
      }
      return { ok: true, summary: `Typed into ${action.selector}`, screenshot: await safeScreenshot(page) };
    }

    case 'extract': {
      const text = await extractCleanText(page, action.selector);
      return {
        ok: true,
        summary: `Extracted ${text.length} chars of main content`,
        data: text,
      };
    }

    case 'scroll': {
      const px = action.amount ?? 800;
      const delta = action.direction === 'up' ? -px : px;
      await page.evaluate((d) => window.scrollBy(0, d), delta);
      return { ok: true, summary: `Scrolled ${action.direction} ${px}px` };
    }

    case 'screenshot': {
      return { ok: true, summary: 'Captured screenshot', screenshot: await safeScreenshot(page) };
    }

    case 'wait': {
      await page.waitForTimeout(action.ms);
      return { ok: true, summary: `Waited ${action.ms}ms` };
    }

    case 'finish': {
      return { ok: true, summary: 'Task complete', data: action.answer };
    }
  }
}

async function safeScreenshot(page: Page): Promise<string | undefined> {
  try {
    const buf = await page.screenshot({ type: 'jpeg', quality: 60, fullPage: false });
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return undefined;
  }
}

/**
 * Reads the meaningful content of a page (or selector), with chrome stripped.
 * Strategy:
 *   1. Clone the DOM in-page, remove nav/footer/aside/script/style/etc.
 *   2. Prefer <main>, <article>, [role=main] — fall back to <body>.
 *   3. Collapse whitespace, drop empty lines.
 * This runs entirely inside the page so we don't pull megabytes of HTML across.
 */
async function extractCleanText(page: Page, selector?: string): Promise<string> {
  try {
    const text = await page.evaluate((sel) => {
      const STRIP = [
        'script', 'style', 'noscript', 'svg', 'iframe',
        'nav', 'aside', 'footer', 'header',
        '[role="navigation"]', '[role="banner"]', '[role="complementary"]', '[role="contentinfo"]',
        '.navbox', '.sidebar', '.mw-jump-link', '.vector-header',
        '.toc', '#toc', '.reflist', '.references',
      ];

      let root: Element | null = null;
      if (sel) {
        root = document.querySelector(sel);
      } else {
        root =
          document.querySelector('main') ??
          document.querySelector('article') ??
          document.querySelector('[role="main"]') ??
          document.querySelector('#mw-content-text') ??
          document.querySelector('#content') ??
          document.body;
      }
      if (!root) return '';

      const clone = root.cloneNode(true) as Element;
      for (const css of STRIP) {
        clone.querySelectorAll(css).forEach((el) => el.remove());
      }

      const raw = (clone as HTMLElement).innerText ?? clone.textContent ?? '';
      return raw
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter((l) => l.length > 0)
        .join('\n');
    }, selector ?? null);

    return text.slice(0, MAX_EXTRACT_CHARS);
  } catch {
    return '';
  }
}

/**
 * Small, cheap snapshot of the page reinjected into every decision step.
 * Intentionally tiny — heavy content lives in WORKING MEMORY when the agent
 * deliberately calls `extract`.
 */
export async function pageContext(page: Page): Promise<string> {
  try {
    const url = page.url();
    const title = await page.title().catch(() => '');
    const snap = await page
      .evaluate(() => {
        const STRIP = ['script', 'style', 'noscript', 'svg', 'iframe', 'nav', 'aside', 'footer', 'header'];
        const root =
          document.querySelector('main') ??
          document.querySelector('article') ??
          document.querySelector('[role="main"]') ??
          document.querySelector('#mw-content-text') ??
          document.body;
        if (!root) return { headings: [] as string[], preview: '' };

        const clone = root.cloneNode(true) as Element;
        for (const css of STRIP) clone.querySelectorAll(css).forEach((el) => el.remove());

        const headings = Array.from(clone.querySelectorAll('h1, h2, h3'))
          .map((h) => (h as HTMLElement).innerText?.trim() ?? '')
          .filter(Boolean)
          .slice(0, 8);

        const preview = ((clone as HTMLElement).innerText ?? '')
          .split('\n')
          .map((l) => l.replace(/\s+/g, ' ').trim())
          .filter((l) => l.length > 2)
          .join(' ')
          .slice(0, 600);

        return { headings, preview };
      })
      .catch(() => ({ headings: [] as string[], preview: '' }));

    const headingLine = snap.headings.length ? `Headings: ${snap.headings.join(' | ')}` : '';
    return [
      `URL: ${url}`,
      `Title: ${title}`,
      headingLine,
      `Preview: ${snap.preview || '(no main content detected)'}`,
    ]
      .filter(Boolean)
      .join('\n');
  } catch {
    return 'No page context available';
  }
}
