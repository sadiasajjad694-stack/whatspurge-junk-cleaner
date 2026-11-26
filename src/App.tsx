/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  HardDrive,
  Copy,
  Film,
  Sliders,
  CheckCircle2,
  Trash2,
  Download,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  History,
  Layers,
  HelpCircle,
  Zap,
  Crown,
} from 'lucide-react';
import { WhatsAppMediaItem, StorageStats, CleaningRule, MediaCategory, CleaningLog } from './types/cleaner';
import { INITIAL_WHATSAPP_ITEMS, INITIAL_CLEANING_RULES } from './data/mockWhatsappData';
import { formatBytes, formatDate } from './utils/formatters';

// Services
import { adMobService } from './services/adMobService';

// Components
import { Navbar } from './components/Navbar';
import { StorageGauge } from './components/StorageGauge';
import { MediaGrid } from './components/MediaGrid';
import { DuplicateManager } from './components/DuplicateManager';
import { LargeFilesHunter } from './components/LargeFilesHunter';
import { AutoCleanRules } from './components/AutoCleanRules';
import { ScannerModal } from './components/ScannerModal';
import { MediaPreviewModal } from './components/MediaPreviewModal';
import { RecycleBinModal } from './components/RecycleBinModal';
import { WhatsappGuideModal } from './components/WhatsappGuideModal';
import { UploadFolderModal } from './components/UploadFolderModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WpurgQuickHelperCard } from './components/WpurgQuickHelperCard';

export default function App() {
  // Theme state
  const [isDark, setIsDark] = useState<boolean>(() => {
    return document.documentElement.classList.contains('dark') || true;
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    void adMobService.initializeSDK();
  }, []);

  const toggleDark = () => {
    setIsDark((prev) => !prev);
  };

  // Main navigation tab
  const [currentTab, setCurrentTab] = useState<'dashboard' | 'explorer' | 'duplicates' | 'large' | 'rules'>('dashboard');
  const [selectedCategory, setSelectedCategory] = useState<MediaCategory | 'all'>('all');

  // Media data & Trash
  const [items, setItems] = useState<WhatsAppMediaItem[]>(INITIAL_WHATSAPP_ITEMS);
  const [trashItems, setTrashItems] = useState<WhatsAppMediaItem[]>([]);
  const [cleaningRules, setCleaningRules] = useState<CleaningRule[]>(INITIAL_CLEANING_RULES);
  const [cleaningLogs, setCleaningLogs] = useState<CleaningLog[]>([
    {
      id: 'log-initial',
      timestamp: new Date(Date.now() - 86400000 * 3).toISOString(),
      filesDeletedCount: 42,
      bytesReclaimed: 1240000000,
      categoriesPurged: ['statuses', 'cache'],
    },
  ]);
  const [isRealDataActive, setIsRealDataActive] = useState(false);

  // Modals
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isWhatsappGuideOpen, setIsWhatsappGuideOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<WhatsAppMediaItem | null>(null);

  // AdMob states & Pro status
  const [isAdLoading, setIsAdLoading] = useState(false);
  const [proStatus, setProStatus] = useState(() => adMobService.isProActive());

  // Feedback states
  const [isCleaningJunk, setIsCleaningJunk] = useState(false);
  const [celebrationNotice, setCelebrationNotice] = useState<string | null>(null);

  // Compute live storage stats
  const stats: StorageStats = useMemo(() => {
    const totalDeviceBytes = 128 * 1024 * 1024 * 1024; // 128 GB
    const whatsAppTotalBytes = items.reduce((acc, item) => acc + item.sizeBytes, 0);
    const junkRecommendedBytes = items
      .filter((i) => i.isJunkRecommended)
      .reduce((acc, item) => acc + item.sizeBytes, 0);

    const categories: MediaCategory[] = [
      'images',
      'videos',
      'voice_notes',
      'documents',
      'statuses',
      'stickers',
      'backups',
      'cache',
    ];

    const categoryBreakdown: Record<MediaCategory, { bytes: number; count: number }> = {} as any;
    categories.forEach((cat) => {
      const catItems = items.filter((i) => i.category === cat);
      categoryBreakdown[cat] = {
        bytes: catItems.reduce((acc, i) => acc + i.sizeBytes, 0),
        count: catItems.length,
      };
    });

    const otherAppsBytes = 56 * 1024 * 1024 * 1024; // ~56 GB OS & other apps
    const usedDeviceBytes = otherAppsBytes + whatsAppTotalBytes;

    return {
      totalDeviceBytes,
      usedDeviceBytes,
      whatsAppTotalBytes,
      junkRecommendedBytes,
      categoryBreakdown,
    };
  }, [items]);

  // Delete items (moves to trash)
  const handleDeleteItems = (ids: string[]) => {
    const idsSet = new Set(ids);
    const toDelete = items.filter((item) => idsSet.has(item.id));
    const remaining = items.filter((item) => !idsSet.has(item.id));

    setTrashItems((prev) => [...toDelete, ...prev]);
    setItems(remaining);

    const bytesReclaimed = toDelete.reduce((acc, i) => acc + i.sizeBytes, 0);
    setCleaningLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        filesDeletedCount: toDelete.length,
        bytesReclaimed,
        categoriesPurged: Array.from(new Set(toDelete.map((i) => i.category))),
      },
      ...prev,
    ]);

    setCelebrationNotice(`Purged ${toDelete.length} files (${formatBytes(bytesReclaimed)} freed)`);
    setTimeout(() => setCelebrationNotice(null), 3500);
  };

  // Internal execution of recommended clean
  const executeCleanRecommendedJunk = () => {
    const junkItems = items.filter((i) => i.isJunkRecommended);
    if (junkItems.length === 0) return;

    setIsCleaningJunk(true);
    setTimeout(() => {
      handleDeleteItems(junkItems.map((i) => i.id));
      setIsCleaningJunk(false);
    }, 700);
  };

  // Helper to show real Google AdMob Interstitial (1 per 5 mins) before proceeding
  const runWithInterstitialAd = (
    triggerSource: 'clean_now' | 'scan_complete',
    action: () => void
  ) => {
    const check = adMobService.canShowInterstitial();
    if (!check.canShow) {
      action();
      return;
    }

    setIsAdLoading(true);
    void adMobService.loadAndShowInterstitial(triggerSource, {
      onDismissed: () => {
        setIsAdLoading(false);
        action();
      },
    });
  };

  // One-tap Clean Now / Optimize with AdMob Interstitial (1 per 5 mins)
  const handleCleanRecommendedJunk = () => {
    runWithInterstitialAd('clean_now', executeCleanRecommendedJunk);
  };

  // Scan complete handler with AdMob Interstitial (1 per 5 mins)
  const handleScanCompleteWithAdCheck = () => {
    setIsScanOpen(false);
    runWithInterstitialAd('scan_complete', () => {
      setSelectedCategory('all');
      setCurrentTab('explorer');
    });
  };

  // Deep Clean Execution (purges recommended junk + sent duplicates + cache)
  const runDeepCleanProcess = () => {
    setIsCleaningJunk(true);
    setTimeout(() => {
      const toClean = items.filter(
        (i) => i.isJunkRecommended || (i.isDuplicate && i.direction === 'sent') || i.category === 'cache'
      );
      if (toClean.length > 0) {
        handleDeleteItems(toClean.map((i) => i.id));
        setCelebrationNotice(`⚡ PRO Deep Clean finished! Reclaimed ${formatBytes(toClean.reduce((a, b) => a + b.sizeBytes, 0))}`);
      } else {
        setCelebrationNotice('⚡ PRO Deep Clean: All junk & duplicate media already cleared!');
      }
      setIsCleaningJunk(false);
      setTimeout(() => setCelebrationNotice(null), 4000);
    }, 800);
  };

  const handleRewardEarned = () => {
    setProStatus(adMobService.isProActive());
    setCelebrationNotice('🎉 Reward Earned! Pro Deep Clean Unlocked for 24 Hours!');
    setTimeout(() => setCelebrationNotice(null), 4500);
    runDeepCleanProcess();
  };

  // Triggered on "Watch Ad to Unlock" (Real Google AdMob Rewarded Ad, max 2 per 15 min)
  const handleTriggerDeepClean = () => {
    const currentPro = adMobService.isProActive();
    if (currentPro.active) {
      runDeepCleanProcess();
      return;
    }

    const check = adMobService.canShowRewarded();
    if (!check.canShow) {
      setCelebrationNotice(`Rewarded Ad limit reached (2 per 15 min). Next ad in ${check.cooldownSeconds}s.`);
      setTimeout(() => setCelebrationNotice(null), 4000);
      return;
    }

    setIsAdLoading(true);
    void adMobService.loadAndShowRewarded({
      onRewarded: () => {
        handleRewardEarned();
      },
      onDismissed: (outcome, detail) => {
        setIsAdLoading(false);
        if (outcome === 'dismissed') {
          setCelebrationNotice('Watch the full video ad to unlock 24h Pro Deep Clean.');
          setTimeout(() => setCelebrationNotice(null), 3500);
        } else if (outcome === 'unavailable') {
          const notice =
            detail === 'native_android_required'
              ? 'Real Google AdMob Rewarded Video runs inside the Android APK build.'
              : 'Ad currently unavailable from Google AdMob. Please try again shortly.';
          setCelebrationNotice(notice);
          setTimeout(() => setCelebrationNotice(null), 4000);
        }
      },
    });
  };

  // WPURG Helper Card Actions (with AdMob Interstitial Ad triggers)
  const handleOpenStorageFromCard = () => {
    runWithInterstitialAd('clean_now', () => {
      setCurrentTab('explorer');
      setSelectedCategory('all');
    });
  };

  const handleCheckCacheFromCard = () => {
    runWithInterstitialAd('scan_complete', () => {
      setIsScanOpen(true);
    });
  };

  const handleShowLargeFilesFromCard = () => {
    runWithInterstitialAd('clean_now', () => {
      setCurrentTab('large');
    });
  };

  // Restore from trash
  const handleRestoreItem = (id: string) => {
    const itemToRestore = trashItems.find((i) => i.id === id);
    if (!itemToRestore) return;
    setTrashItems((prev) => prev.filter((i) => i.id !== id));
    setItems((prev) => [itemToRestore, ...prev]);
  };

  const handleRestoreAll = () => {
    setItems((prev) => [...trashItems, ...prev]);
    setTrashItems([]);
  };

  const handleEmptyTrash = () => {
    setTrashItems([]);
  };

  // Toggle rules
  const handleToggleRule = (id: string) => {
    setCleaningRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  // Apply active rules
  const handleApplyRules = () => {
    const enabledCategories = new Set(
      cleaningRules.filter((r) => r.enabled).map((r) => r.category)
    );

    const itemsToPurge = items.filter((item) => {
      if (item.isJunkRecommended) {
        if (enabledCategories.has('all')) return true;
        if (enabledCategories.has(item.category)) return true;
      }
      return false;
    });

    if (itemsToPurge.length > 0) {
      handleDeleteItems(itemsToPurge.map((i) => i.id));
    }
  };

  // Import real files
  const handleImportRealFiles = (newItems: WhatsAppMediaItem[]) => {
    setItems(newItems);
    setIsRealDataActive(true);
    setCurrentTab('explorer');
    setSelectedCategory('all');
  };

  const handleResetDemoData = () => {
    setItems(INITIAL_WHATSAPP_ITEMS);
    setIsRealDataActive(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onOpenScan={() => setIsScanOpen(true)}
        onOpenTrash={() => setIsTrashOpen(true)}
        trashCount={trashItems.length}
        isDark={isDark}
        toggleDark={toggleDark}
        onOpenUpload={() => setIsUploadOpen(true)}
        isProActive={proStatus.active}
        onOpenUnlockPro={handleTriggerDeepClean}
      />

      {/* Reclaimed toast notice */}
      {celebrationNotice && (
        <div className="fixed bottom-20 md:bottom-8 right-6 z-50 bg-emerald-600 text-white py-3 px-5 rounded-2xl shadow-2xl flex items-center gap-3 animate-scale-up border border-emerald-400/30">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-xs font-bold">{celebrationNotice}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-24 md:pb-8">
        
        {/* Tab 1: Dashboard / Overview */}
        {currentTab === 'dashboard' && (
          <div className="space-y-6">
            {/* WPURG Smart Storage Cleaner Card (User Request) */}
            <WpurgQuickHelperCard
              onOpenStorage={handleOpenStorageFromCard}
              onCheckCache={handleCheckCacheFromCard}
              onShowLargeFiles={handleShowLargeFilesFromCard}
            />

            {/* Storage Gauge Card */}
            <StorageGauge
              stats={stats}
              onCleanJunk={handleCleanRecommendedJunk}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                setCurrentTab('explorer');
              }}
              isCleaning={isCleaningJunk}
              isAdLoading={isAdLoading}
              onDeepCleanPro={handleTriggerDeepClean}
              isProActive={proStatus.active}
            />

            {/* Quick Action Bento Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Card 1: Duplicate Media Shortcut */}
              <div
                onClick={() => setCurrentTab('duplicates')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-blue-500/50 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Copy className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-blue-500 flex items-center gap-1">
                    <span>Manage</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                  Duplicate Forwards
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  Find and purge identical memes and photos forwarded across multiple groups.
                </p>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                  {items.filter((i) => i.isDuplicate).length} duplicate files found
                </div>
              </div>

              {/* Card 2: Large Videos & Media */}
              <div
                onClick={() => setCurrentTab('large')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-red-500/50 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Film className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-red-500 flex items-center gap-1">
                    <span>Target</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                  Heavy Files (&gt;20MB)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  Target heavy video streams and database snapshots consuming bulk storage.
                </p>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                  {items.filter((i) => i.sizeBytes >= 20971520).length} heavy items
                </div>
              </div>

              {/* Card 3: Storage Tips & Phone Cleaner Rules */}
              <div
                onClick={() => setIsWhatsappGuideOpen(true)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-emerald-500/50 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-emerald-500 flex items-center gap-1">
                    <span>Guide</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                  Stop Storage Bleed
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  Learn how to turn off automatic media downloads and use Storage Cleaner habits to free up to 10GB monthly.
                </p>
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  3 simple steps
                </div>
              </div>
            </div>

            {/* Recent Cleanups History */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-400" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cleaning Activity Log
                  </h4>
                </div>
                <span className="text-xs text-slate-400">
                  Total reclaimed all-time:{' '}
                  <strong className="text-emerald-500 tabular-nums">
                    {formatBytes(cleaningLogs.reduce((acc, l) => acc + l.bytesReclaimed, 0))}
                  </strong>
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {cleaningLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Purged {log.filesDeletedCount} redundant items
                      </span>
                      <span className="text-slate-400 block text-[11px]">
                        {formatDate(log.timestamp)} · Categories: {log.categoriesPurged.join(', ')}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-emerald-500 tabular-nums">
                      +{formatBytes(log.bytesReclaimed)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Explorer / Media Folders */}
        {currentTab === 'explorer' && (
          <MediaGrid
            items={items}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onPreviewItem={setPreviewItem}
            onDeleteItems={handleDeleteItems}
          />
        )}

        {/* Tab 3: Duplicates */}
        {currentTab === 'duplicates' && (
          <DuplicateManager
            items={items}
            onDeleteItems={handleDeleteItems}
            onPreviewItem={setPreviewItem}
          />
        )}

        {/* Tab 4: Large Files */}
        {currentTab === 'large' && (
          <LargeFilesHunter
            items={items}
            onDeleteItems={handleDeleteItems}
            onPreviewItem={setPreviewItem}
          />
        )}

        {/* Tab 5: Auto-Rules */}
        {currentTab === 'rules' && (
          <AutoCleanRules
            rules={cleaningRules}
            onToggleRule={handleToggleRule}
            onApplyRules={handleApplyRules}
            onOpenWhatsappGuide={() => setIsWhatsappGuideOpen(true)}
          />
        )}
      </main>

      {/* Mobile Ergonomic Bottom Tab Bar (Pattern 1 from Mobile Touch Apps reference) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center h-16 px-1 shadow-lg">
        <button
          onClick={() => setCurrentTab('dashboard')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
            currentTab === 'dashboard' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <HardDrive className="w-5 h-5" />
          <span className="text-[10px] mt-1">Storage</span>
        </button>

        <button
          onClick={() => setCurrentTab('explorer')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
            currentTab === 'explorer' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <Layers className="w-5 h-5" />
          <span className="text-[10px] mt-1">Folders</span>
        </button>

        <button
          onClick={() => setCurrentTab('duplicates')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
            currentTab === 'duplicates' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <Copy className="w-5 h-5" />
          <span className="text-[10px] mt-1">Duplicates</span>
        </button>

        <button
          onClick={() => setCurrentTab('large')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
            currentTab === 'large' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <Film className="w-5 h-5" />
          <span className="text-[10px] mt-1">Large</span>
        </button>

        <button
          onClick={() => setCurrentTab('rules')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
            currentTab === 'rules' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'
          }`}
        >
          <Sliders className="w-5 h-5" />
          <span className="text-[10px] mt-1">Rules</span>
        </button>
      </nav>

      {/* Modals */}
      <ScannerModal
        isOpen={isScanOpen}
        onClose={() => setIsScanOpen(false)}
        onScanComplete={handleScanCompleteWithAdCheck}
        currentJunkBytes={stats.junkRecommendedBytes}
      />

      <MediaPreviewModal
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        onDelete={(id) => handleDeleteItems([id])}
      />

      <RecycleBinModal
        isOpen={isTrashOpen}
        onClose={() => setIsTrashOpen(false)}
        trashItems={trashItems}
        onRestoreItem={handleRestoreItem}
        onRestoreAll={handleRestoreAll}
        onEmptyTrash={handleEmptyTrash}
      />

      <WhatsappGuideModal
        isOpen={isWhatsappGuideOpen}
        onClose={() => setIsWhatsappGuideOpen(false)}
      />

      <UploadFolderModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onImportRealFiles={handleImportRealFiles}
        onResetDemoData={handleResetDemoData}
        isRealDataActive={isRealDataActive}
      />

      {/* PWA Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
