import type { BrowserContext } from 'playwright';

/**
 * Pin a recent stable Chrome on Windows. The User-Agent, the Sec-Ch-Ua client hints,
 * and the in-page navigator.userAgentData MUST all agree or the site flags us.
 */
export const CHROME_VERSION = '131';
export const CHROME_FULL_VERSION = '131.0.6778.86';
export const USER_AGENT = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_FULL_VERSION} Safari/537.36`;

export const STEALTH_HEADERS = {
  'Accept':
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br, zstd',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Ch-Ua': `"Google Chrome";v="${CHROME_VERSION}", "Chromium";v="${CHROME_VERSION}", "Not?A_Brand";v="24"`,
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
};

export const CHROME_LAUNCH_ARGS = [
  '--disable-blink-features=AutomationControlled',
  '--disable-features=IsolateOrigins,site-per-process,AutomationControlled',
  '--no-default-browser-check',
  '--no-first-run',
  '--disable-infobars',
  '--disable-dev-shm-usage',
  '--disable-extensions',
  '--disable-popup-blocking',
  '--password-store=basic',
];

/**
 * Injected before any page script runs. Patches the well-known Playwright leaks.
 * Kept conservative — overpatching is itself detectable.
 */
const INIT_SCRIPT = `
(() => {
  // 1. navigator.webdriver — biggest tell. Remove it.
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });

  // 2. window.chrome — present in real Chrome, missing in headless.
  if (!window.chrome) {
    window.chrome = { runtime: {}, loadTimes: function(){}, csi: function(){}, app: {} };
  }

  // 3. navigator.plugins — headless reports [], real Chrome reports a few.
  Object.defineProperty(Navigator.prototype, 'plugins', {
    get: () => {
      const arr = [
        { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
        { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: '' },
        { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: '' },
        { name: 'Microsoft Edge PDF Viewer', filename: 'internal-pdf-viewer', description: '' },
        { name: 'WebKit built-in PDF', filename: 'internal-pdf-viewer', description: '' },
      ];
      arr.__proto__ = PluginArray.prototype;
      return arr;
    },
    configurable: true,
  });

  // 4. navigator.languages — should be a non-empty array.
  Object.defineProperty(Navigator.prototype, 'languages', { get: () => ['en-US', 'en'], configurable: true });

  // 5. permissions.query for notifications — headless says 'denied', real says 'default'.
  if (navigator.permissions && navigator.permissions.query) {
    const origQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (params) => {
      if (params && params.name === 'notifications') {
        return Promise.resolve({ state: 'default', name: 'notifications', onchange: null });
      }
      return origQuery(params);
    };
  }

  // 6. WebGL vendor/renderer — common fingerprint check.
  const getParameterProxy = (orig) => function (parameter) {
    if (parameter === 37445) return 'Intel Inc.';            // UNMASKED_VENDOR_WEBGL
    if (parameter === 37446) return 'Intel Iris OpenGL Engine'; // UNMASKED_RENDERER_WEBGL
    return orig.apply(this, [parameter]);
  };
  if (typeof WebGLRenderingContext !== 'undefined') {
    WebGLRenderingContext.prototype.getParameter = getParameterProxy(WebGLRenderingContext.prototype.getParameter);
  }
  if (typeof WebGL2RenderingContext !== 'undefined') {
    WebGL2RenderingContext.prototype.getParameter = getParameterProxy(WebGL2RenderingContext.prototype.getParameter);
  }

  // 7. navigator.hardwareConcurrency / deviceMemory — sensible desktop values.
  Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 8, configurable: true });
  Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 8, configurable: true });
})();
`;

export async function applyStealth(context: BrowserContext): Promise<void> {
  await context.addInitScript(INIT_SCRIPT);
  await context.setExtraHTTPHeaders(STEALTH_HEADERS);
}
