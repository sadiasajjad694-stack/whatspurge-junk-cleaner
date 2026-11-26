import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  AdMob,
  InterstitialAdPluginEvents,
  RewardAdPluginEvents,
  type AdLoadInfo,
  type AdMobError,
  type AdMobRewardItem,
} from '@capacitor-community/admob';

/**
 * Production Google AdMob SDK Service for Capacitor Android
 *
 * - App ID: ca-app-pub-5810818088164411~1736087528
 * - Interstitial Ad Unit ID: ca-app-pub-5810818088164411/7800813326
 *   Frequency cap: max 1 ad per 5 minutes (300,000 ms)
 * - Rewarded Ad Unit ID: ca-app-pub-5810818088164411/6675433916
 *   Frequency cap: max 2 ads per 15 minutes (900,000 ms)
 */

declare global {
  interface Window {
    adsbygoogle?: unknown[];
    adBreak?: (options: {
      type: 'start' | 'pause' | 'next' | 'browse' | 'reward';
      name: string;
      beforeAd?: () => void;
      afterAd?: () => void;
      beforeReward?: (showAdFn: () => void) => void;
      adDismissed?: () => void;
      adViewed?: () => void;
      adBreakDone?: (placementInfo: {
        breakType: string;
        breakName: string;
        breakFormat: string;
        breakStatus: string;
      }) => void;
    }) => void;
    adConfig?: (options: {
      preloadAdBreaks?: 'on' | 'auto';
      sound?: 'on' | 'off';
      onReady?: () => void;
    }) => void;
  }
}

export const ADMOB_CONFIG = {
  APP_ID: import.meta.env.VITE_ADMOB_APP_ID || 'ca-app-pub-5810818088164411~1736087528',
  INTERSTITIAL_AD_UNIT_ID: 'ca-app-pub-5810818088164411/7800813326',
  REWARDED_AD_UNIT_ID: 'ca-app-pub-5810818088164411/6675433916',
  INTERSTITIAL_COOLDOWN_MS: 5 * 60 * 1000, // 1 ad per 5 minutes
  REWARDED_WINDOW_MS: 15 * 60 * 1000, // 15-minute sliding window
  REWARDED_MAX_PER_WINDOW: 2, // Max 2 ads per 15 minutes
  PRO_UNLOCK_DURATION_MS: 24 * 60 * 60 * 1000, // 24-hour Pro Deep Clean unlock
} as const;

const STORAGE_KEYS = {
  LAST_INTERSTITIAL: 'wpurge_admob_last_interstitial',
  REWARDED_HISTORY: 'wpurge_admob_rewarded_history',
  PRO_EXPIRY: 'wpurge_admob_pro_expiry',
} as const;

export interface InterstitialLifecycleCallbacks {
  onLoaded?: () => void;
  onShowed?: () => void;
  onDismissed: (outcome: 'shown' | 'unavailable', detail?: string) => void;
}

export interface RewardedLifecycleCallbacks {
  onLoaded?: () => void;
  onShowed?: () => void;
  onRewarded: () => void;
  onDismissed: (outcome: 'rewarded' | 'dismissed' | 'unavailable', detail?: string) => void;
}

class AdMobManager {
  private sdkInitialized = false;

  /**
   * Initialize the Google Mobile Ads SDK in production mode (real ads only).
   */
  async initializeSDK(): Promise<void> {
    if (this.sdkInitialized) return;

    try {
      if (Capacitor.isNativePlatform()) {
        await AdMob.initialize({
          initializeForTesting: false,
        });
      } else if (typeof window !== 'undefined' && typeof window.adConfig === 'function') {
        window.adConfig({
          preloadAdBreaks: 'on',
          sound: 'on',
        });
      }
      this.sdkInitialized = true;
    } catch {
      // Native SDK not active in standard browser environment
    }
  }

  /**
   * Load and show a real Google AdMob Interstitial Ad.
   * Respects 1 ad per 5 minutes frequency cap and uses production ad unit ID only.
   */
  async loadAndShowInterstitial(
    triggerName: 'clean_now' | 'scan_complete',
    callbacks: InterstitialLifecycleCallbacks
  ): Promise<() => void> {
    let cancelled = false;
    const handles: PluginListenerHandle[] = [];
    let webTimeoutId: number | undefined;

    const cleanup = () => {
      cancelled = true;
      if (webTimeoutId !== undefined) {
        window.clearTimeout(webTimeoutId);
      }
      handles.forEach((handle) => {
        try {
          void handle.remove();
        } catch {
          // ignore listener removal errors
        }
      });
    };

    const finish = (outcome: 'shown' | 'unavailable', detail?: string) => {
      if (cancelled) return;
      cleanup();
      if (outcome === 'shown') {
        this.recordInterstitialShown();
      }
      callbacks.onDismissed(outcome, detail);
    };

    if (Capacitor.isNativePlatform()) {
      try {
        await this.initializeSDK();

        const loadedHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.Loaded,
          (_info: AdLoadInfo) => {
            if (!cancelled) callbacks.onLoaded?.();
          }
        );
        const showedHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.Showed,
          () => {
            if (!cancelled) callbacks.onShowed?.();
          }
        );
        const dismissedHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.Dismissed,
          () => {
            finish('shown', 'native_admob_dismissed');
          }
        );
        const failedLoadHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.FailedToLoad,
          (error: AdMobError) => {
            finish('unavailable', error.message || `Load error (${error.code})`);
          }
        );
        const failedShowHandle = await AdMob.addListener(
          InterstitialAdPluginEvents.FailedToShow,
          (error: AdMobError) => {
            finish('unavailable', error.message || `Show error (${error.code})`);
          }
        );

        handles.push(
          loadedHandle,
          showedHandle,
          dismissedHandle,
          failedLoadHandle,
          failedShowHandle
        );

        const loadInfo = await AdMob.prepareInterstitial({
          adId: ADMOB_CONFIG.INTERSTITIAL_AD_UNIT_ID,
          isTesting: false,
        });

        if (!cancelled) {
          callbacks.onLoaded?.();
          await AdMob.showInterstitial({ adId: loadInfo.adUnitId });
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Native AdMob SDK unavailable';
        finish('unavailable', message);
      }
      return cleanup;
    }

    // Browser environment: attempt real Google Ad Placement API only (no fake/demo modal)
    try {
      await this.initializeSDK();

      if (typeof window !== 'undefined' && typeof window.adBreak === 'function') {
        let adStarted = false;

        webTimeoutId = window.setTimeout(() => {
          if (!adStarted) {
            finish('unavailable', 'ad_script_timeout');
          }
        }, 4000);

        window.adBreak({
          type: 'next',
          name: triggerName,
          beforeAd: () => {
            adStarted = true;
            if (webTimeoutId !== undefined) {
              window.clearTimeout(webTimeoutId);
              webTimeoutId = undefined;
            }
            if (!cancelled) {
              callbacks.onLoaded?.();
              callbacks.onShowed?.();
            }
          },
          adBreakDone: (placementInfo) => {
            if (adStarted || placementInfo.breakStatus === 'viewed') {
              finish('shown', placementInfo.breakStatus);
            } else {
              finish('unavailable', placementInfo.breakStatus);
            }
          },
        });
      } else {
        finish('unavailable', 'native_android_required');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Web Ad Placement error';
      finish('unavailable', message);
    }

    return cleanup;
  }

  /**
   * Load and show a real Google AdMob Rewarded Ad on Capacitor Android/iOS.
   * Respects max 2 ads per 15 minutes frequency cap and uses production ad unit ID only.
   */
  async loadAndShowRewarded(callbacks: RewardedLifecycleCallbacks): Promise<() => void> {
    let cancelled = false;
    let rewardEarned = false;
    const handles: PluginListenerHandle[] = [];

    const cleanup = () => {
      cancelled = true;
      handles.forEach((handle) => {
        try {
          void handle.remove();
        } catch {
          // ignore listener removal errors
        }
      });
    };

    const finish = (
      outcome: 'rewarded' | 'dismissed' | 'unavailable',
      detail?: string
    ) => {
      if (cancelled) return;
      cleanup();
      callbacks.onDismissed(outcome, detail);
    };

    if (!Capacitor.isNativePlatform()) {
      finish('unavailable', 'native_android_required');
      return cleanup;
    }

    try {
      await this.initializeSDK();

      const loadedHandle = await AdMob.addListener(
        RewardAdPluginEvents.Loaded,
        (_info: AdLoadInfo) => {
          if (!cancelled) callbacks.onLoaded?.();
        }
      );
      const showedHandle = await AdMob.addListener(
        RewardAdPluginEvents.Showed,
        () => {
          if (!cancelled) callbacks.onShowed?.();
        }
      );
      const rewardedHandle = await AdMob.addListener(
        RewardAdPluginEvents.Rewarded,
        (_reward: AdMobRewardItem) => {
          if (!cancelled && !rewardEarned) {
            rewardEarned = true;
            this.recordRewardedShown();
            this.grantProReward();
            callbacks.onRewarded();
          }
        }
      );
      const dismissedHandle = await AdMob.addListener(
        RewardAdPluginEvents.Dismissed,
        () => {
          finish(rewardEarned ? 'rewarded' : 'dismissed');
        }
      );
      const failedLoadHandle = await AdMob.addListener(
        RewardAdPluginEvents.FailedToLoad,
        (error: AdMobError) => {
          finish('unavailable', error.message || `Load error (${error.code})`);
        }
      );
      const failedShowHandle = await AdMob.addListener(
        RewardAdPluginEvents.FailedToShow,
        (error: AdMobError) => {
          finish('unavailable', error.message || `Show error (${error.code})`);
        }
      );

      handles.push(
        loadedHandle,
        showedHandle,
        rewardedHandle,
        dismissedHandle,
        failedLoadHandle,
        failedShowHandle
      );

      const loadInfo = await AdMob.prepareRewardVideoAd({
        adId: ADMOB_CONFIG.REWARDED_AD_UNIT_ID,
        isTesting: false,
      });

      if (!cancelled) {
        callbacks.onLoaded?.();
        await AdMob.showRewardVideoAd({ adId: loadInfo.adUnitId });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Native Rewarded SDK unavailable';
      finish('unavailable', message);
    }

    return cleanup;
  }

  /**
   * Check if Interstitial ad can be displayed (max 1 ad per 5 minutes)
   */
  canShowInterstitial(): { canShow: boolean; remainingSeconds: number } {
    try {
      const lastShownStr = localStorage.getItem(STORAGE_KEYS.LAST_INTERSTITIAL);
      if (!lastShownStr) return { canShow: true, remainingSeconds: 0 };

      const lastShown = parseInt(lastShownStr, 10);
      const elapsed = Date.now() - lastShown;

      if (elapsed >= ADMOB_CONFIG.INTERSTITIAL_COOLDOWN_MS) {
        return { canShow: true, remainingSeconds: 0 };
      }

      const remainingMs = ADMOB_CONFIG.INTERSTITIAL_COOLDOWN_MS - elapsed;
      return {
        canShow: false,
        remainingSeconds: Math.ceil(remainingMs / 1000),
      };
    } catch {
      return { canShow: true, remainingSeconds: 0 };
    }
  }

  /**
   * Record that an Interstitial ad was displayed
   */
  recordInterstitialShown(): void {
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_INTERSTITIAL, Date.now().toString());
    } catch {
      // ignore storage errors
    }
  }

  /**
   * Check if Rewarded ad can be displayed (max 2 ads per 15 minutes)
   */
  canShowRewarded(): {
    canShow: boolean;
    remainingInWindow: number;
    cooldownSeconds: number;
  } {
    try {
      const now = Date.now();
      const historyStr = localStorage.getItem(STORAGE_KEYS.REWARDED_HISTORY);
      let history: number[] = historyStr ? JSON.parse(historyStr) : [];

      history = history.filter((ts) => now - ts < ADMOB_CONFIG.REWARDED_WINDOW_MS);
      localStorage.setItem(STORAGE_KEYS.REWARDED_HISTORY, JSON.stringify(history));

      const count = history.length;
      if (count < ADMOB_CONFIG.REWARDED_MAX_PER_WINDOW) {
        return {
          canShow: true,
          remainingInWindow: ADMOB_CONFIG.REWARDED_MAX_PER_WINDOW - count,
          cooldownSeconds: 0,
        };
      }

      const oldest = Math.min(...history);
      const remainingMs = ADMOB_CONFIG.REWARDED_WINDOW_MS - (now - oldest);
      return {
        canShow: false,
        remainingInWindow: 0,
        cooldownSeconds: Math.max(0, Math.ceil(remainingMs / 1000)),
      };
    } catch {
      return { canShow: true, remainingInWindow: 2, cooldownSeconds: 0 };
    }
  }

  /**
   * Record that a Rewarded ad was completed
   */
  recordRewardedShown(): void {
    try {
      const now = Date.now();
      const historyStr = localStorage.getItem(STORAGE_KEYS.REWARDED_HISTORY);
      let history: number[] = historyStr ? JSON.parse(historyStr) : [];
      history = history.filter((ts) => now - ts < ADMOB_CONFIG.REWARDED_WINDOW_MS);
      history.push(now);
      localStorage.setItem(STORAGE_KEYS.REWARDED_HISTORY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }

  /**
   * Grant 24-hour Pro Deep Clean unlock after completing a Rewarded Ad
   */
  grantProReward(durationMs = ADMOB_CONFIG.PRO_UNLOCK_DURATION_MS): number {
    const expiry = Date.now() + durationMs;
    try {
      localStorage.setItem(STORAGE_KEYS.PRO_EXPIRY, expiry.toString());
    } catch {
      // ignore storage errors
    }
    return expiry;
  }

  /**
   * Check if Pro Deep Clean is currently unlocked
   */
  isProActive(): { active: boolean; remainingHours: number } {
    try {
      const expiryStr = localStorage.getItem(STORAGE_KEYS.PRO_EXPIRY);
      if (!expiryStr) return { active: false, remainingHours: 0 };

      const expiry = parseInt(expiryStr, 10);
      const remainingMs = expiry - Date.now();
      if (remainingMs > 0) {
        return {
          active: true,
          remainingHours: Math.ceil(remainingMs / (1000 * 60 * 60)),
        };
      }
      return { active: false, remainingHours: 0 };
    } catch {
      return { active: false, remainingHours: 0 };
    }
  }
}

export const adMobService = new AdMobManager();
