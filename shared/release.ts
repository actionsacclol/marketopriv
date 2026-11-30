// Reading the newest Marketo release off its download page (krypt.cc/tools/marketo). The page links the installers
// with the version in their names, e.g.
//   https://cdn.krypt.cc/tools/marketo/download-windows/Krypt_Marketo_Setup_1.4.4_1796021967193.exe
//   https://cdn.krypt.cc/tools/marketo/download-macos/Krypt_Marketo-1.4.4-arm64_1796021975692.dmg
// so publishing a higher number is all it takes for every hub to see the update. Pure, so it can be tested.

export interface Release {
  version: string;
  /** The installer for this computer, when the page has one. */
  file?: string;
}

const INSTALLER = /https:\/\/(?:cdn\.)?krypt\.cc\/[^\s"'<>\\]*?Krypt_Marketo[^\s"'<>\\/]*?\.(?:exe|dmg)/gi;
const VERSION_IN = /Krypt_Marketo(?:_Setup)?[_-](\d+\.\d+(?:\.\d+)?)/i;

const parts = (v: string): number[] => v.split('.').map((x) => Number.parseInt(x, 10) || 0);
const cmp = (a: string, b: string): number => {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/** Only installers on krypt.cc's own hosts, over https. */
export function trustedDownload(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'krypt.cc' || u.hostname === 'cdn.krypt.cc') && /\.(exe|dmg)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/** Does this installer fit this computer: the .exe on Windows, the .dmg on a Mac (an arm64 one only on Apple silicon). */
function fits(url: string, platform: string, arch: string): boolean {
  if (platform === 'win32') return /\.exe$/i.test(url);
  if (platform === 'darwin') return /\.dmg$/i.test(url) && (!/arm64/i.test(url) || arch === 'arm64');
  return false;
}

/**
 * The highest version on the page (from any installer, so a Linux hub still hears of it) and, when the page has one,
 * the installer for this computer at that version.
 */
export function pickRelease(html: string, platform: string, arch: string): Release | null {
  const links = [...new Set(html.match(INSTALLER) ?? [])].filter(trustedDownload);
  let best: string | null = null;
  for (const l of links) {
    const v = VERSION_IN.exec(l)?.[1];
    if (v && (!best || cmp(v, best) > 0)) best = v;
  }
  if (!best) return null;
  const file = links.find((l) => VERSION_IN.exec(l)?.[1] === best && fits(l, platform, arch));
  return { version: best, ...(file ? { file } : {}) };
}

/** The name it is saved under in Downloads: the page's name without the upload number ("Krypt_Marketo_Setup_1.5.1.exe"). */
export function releaseFileName(url: string): string {
  const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? 'Krypt_Marketo_Setup.exe');
  return name.replace(/_\d{10,}(\.(?:exe|dmg))$/i, '$1').replace(/[^\w.-]/g, '_');
}
