import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { applyStealth, CHROME_LAUNCH_ARGS, USER_AGENT } from './stealth.js';

class BrowserManager {
  private browser: Browser | null = null;
  private sessions = new Map<string, { context: BrowserContext; page: Page }>();

  private async ensureBrowser(): Promise<Browser> {
    if (this.browser && this.browser.isConnected()) return this.browser;
    this.browser = await chromium.launch({
      headless: process.env.BROWSER_HEADLESS !== 'false',
      args: CHROME_LAUNCH_ARGS,
    });
    return this.browser;
  }

  async acquireSession(sessionId: string): Promise<{ context: BrowserContext; page: Page }> {
    const existing = this.sessions.get(sessionId);
    if (existing) return existing;

    const browser = await this.ensureBrowser();
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      userAgent: USER_AGENT,
      locale: 'en-US',
      timezoneId: 'America/New_York',
      colorScheme: 'light',
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
      javaScriptEnabled: true,
    });

    await applyStealth(context);

    const page = await context.newPage();
    const session = { context, page };
    this.sessions.set(sessionId, session);
    return session;
  }

  async releaseSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    try {
      await session.context.close();
    } catch {
      /* ignore */
    }
  }

  async shutdown(): Promise<void> {
    for (const id of [...this.sessions.keys()]) await this.releaseSession(id);
    if (this.browser) {
      try {
        await this.browser.close();
      } catch {
        /* ignore */
      }
      this.browser = null;
    }
  }
}

export const browserManager = new BrowserManager();
