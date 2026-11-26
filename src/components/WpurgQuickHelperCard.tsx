import React, { useState } from 'react';
import { HardDrive, Trash2, Film, ArrowRight, Sparkles, CheckCircle2, Info } from 'lucide-react';

interface WpurgQuickHelperCardProps {
  onOpenStorage: () => void;
  onCheckCache: () => void;
  onShowLargeFiles: () => void;
}

export const WpurgQuickHelperCard: React.FC<WpurgQuickHelperCardProps> = ({
  onOpenStorage,
  onCheckCache,
  onShowLargeFiles,
}) => {
  const [resultText, setResultText] = useState<string>('Result will appear here...');
  const [activeAction, setActiveAction] = useState<'storage' | 'cache' | 'files' | null>(null);

  const handleOpenStorage = () => {
    setResultText('Go to Settings > Storage and delete large unnecessary files yourself. This is genuine cleanup.');
    setActiveAction('storage');
    // Trigger action with AdMob check
    onOpenStorage();
  };

  const handleCheckCache = () => {
    setResultText('Checking cache... Clean temporary app cache via Settings > Apps > Storage > Clear Cache.');
    setActiveAction('cache');
    onCheckCache();
  };

  const handleShowFiles = () => {
    setResultText('Open Files App > Large Files to review heavy media and forwarded videos consuming your storage.');
    setActiveAction('files');
    onShowLargeFiles();
  };

  return (
    <div className="space-y-4">
      {/* Top Banner Card matching user design */}
      <div className="bg-emerald-600 dark:bg-emerald-700 text-white p-6 sm:p-7 rounded-2xl shadow-md text-center transition-all space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight m-0">
          Wpurge - Phone Cleaner &amp; Storage Manager
        </h1>
        <p className="text-sm sm:text-base font-semibold opacity-95">
          Phone Cleaner · Storage Cleaner · Junk Cleaner
        </p>
        <p className="text-xs sm:text-sm text-emerald-50 max-w-md mx-auto pt-1 leading-relaxed">
          This app doesn't delete files automatically. It takes you to storage where you can delete files yourself.
        </p>
      </div>

      {/* Main Action Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-7 shadow-sm text-center space-y-4">
        <div className="space-y-1.5 max-w-lg mx-auto">
          <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Free Up Space with Smart Storage Cleaner
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Use Wpurge Cache Cleaner, Junk Cleaner, and Large Files finder to inspect your device safely and clean up storage yourself.
          </p>
        </div>

        {/* 3 Main Action Buttons */}
        <div className="space-y-3 max-w-md mx-auto pt-2">
          <button
            onClick={handleOpenStorage}
            className="w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-base sm:text-lg rounded-xl transition-all shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-2.5 active:scale-[0.98]"
          >
            <HardDrive className="w-5 h-5" />
            <span>Open Storage</span>
          </button>

          <button
            onClick={handleCheckCache}
            className="w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-base sm:text-lg rounded-xl transition-all shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-2.5 active:scale-[0.98]"
          >
            <Trash2 className="w-5 h-5" />
            <span>Check Cache</span>
          </button>

          <button
            onClick={handleShowFiles}
            className="w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-base sm:text-lg rounded-xl transition-all shadow-sm shadow-emerald-600/20 flex items-center justify-center gap-2.5 active:scale-[0.98]"
          >
            <Film className="w-5 h-5" />
            <span>View Large Files</span>
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 pt-2">
          The next page will open after viewing a short ad. This keeps the app 100% free.
        </p>
      </div>

      {/* Result Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm text-center">
        <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
          <Info className="w-3.5 h-3.5 text-emerald-500" />
          <span>Result</span>
        </div>
        <p
          id="result"
          className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 max-w-lg mx-auto py-1"
        >
          {resultText}
        </p>

        {activeAction && (
          <div className="mt-3 flex items-center justify-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-bold">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {activeAction === 'storage' && 'Opening Storage view...'}
              {activeAction === 'cache' && 'Starting cache scan...'}
              {activeAction === 'files' && 'Opening large files list...'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
