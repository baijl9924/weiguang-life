/**
 * Resolves static asset URLs (`./art/...`, `./audio/...`) across all hosting modes:
 * - Self-hosted (`https://slowreel.cc.cd/`): keeps relative `./art/...`
 * - QMuse CDN hosting (`https://*.app.qmuse.pub/`): resolves against `window.publicPath`
 *   (`https://renderstatic.qmuse.pub/p/muse/<appId>/...`) so images and audio never 404.
 * - Static ZIP hosting: uses `window.publicPath` if injected by the host, else relative `./...`.
 */
export function resolveAssetUrl(relPath: string): string {
  const clean = relPath.replace(/^\.?\//, '');
  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      publicPath?: string;
      __basement_public_path__?: string;
    };
    const rawBase = (win.publicPath || win.__basement_public_path__ || '').trim();
    if (rawBase && /^https?:\/\//i.test(rawBase)) {
      return `${rawBase.replace(/\/+$/, '')}/${clean}`;
    }
  }
  return `./${clean}`;
}
