import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111730]/85 border border-white/15 px-4 text-sm font-semibold text-slate-100 hover:bg-[#1B2347] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4 text-amber-400" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#111730] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3
                id="install-guide-title"
                className="font-display text-3xl font-extrabold tracking-wide text-slate-100"
              >
                {isIOS ? 'Install on iPhone / iPad' : 'Install Sharu Dash'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-300 leading-relaxed">
                <li>1. Open this game directly in Safari (outside any embedded preview).</li>
                <li>
                  2. Tap the <strong className="text-slate-100">Share</strong> button in Safari&apos;s toolbar.
                </li>
                <li>
                  3. Scroll down and tap <strong className="text-slate-100">Add to Home Screen</strong>.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-300 leading-relaxed">
                <li>1. Open the app URL directly in Chrome, Edge, or Android Chrome (outside an embedded frame).</li>
                <li>
                  2. Click the <strong className="text-slate-100">Install</strong> icon in the address bar, or open the browser menu and select <strong className="text-slate-100">Install App</strong> / <strong className="text-slate-100">Add to Home screen</strong>.
                </li>
                <li>3. Launch anytime from your home screen or desktop—runs offline too.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
