import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetCrazyGames,
  gameplayStart,
  gameplayStop,
  initCrazyGames,
  loadingStart,
  onPlatformMuteChange,
  requestMidgameAd,
  type CrazySdk,
} from './crazygames';

type AdCallbacks = Parameters<CrazySdk['ad']['requestAd']>[1];

function fakeSdk(overrides: Partial<CrazySdk> = {}) {
  const calls: string[] = [];
  let adCallbacks: AdCallbacks | undefined;
  const settingsListeners: Array<() => void> = [];
  const sdk: CrazySdk = {
    environment: 'crazygames',
    init: () => Promise.resolve(),
    game: {
      loadingStart: () => void calls.push('loadingStart'),
      loadingStop: () => void calls.push('loadingStop'),
      gameplayStart: () => void calls.push('gameplayStart'),
      gameplayStop: () => void calls.push('gameplayStop'),
      happytime: () => void calls.push('happytime'),
      settings: { muteAudio: false },
      addSettingsChangeListener: (fn: () => void) => void settingsListeners.push(fn),
      removeSettingsChangeListener: () => {},
    },
    ad: {
      requestAd: (type, callbacks) => {
        calls.push(`requestAd:${type}`);
        adCallbacks = callbacks;
      },
    },
    banner: {
      requestResponsiveBanner: () => Promise.resolve(),
      clearAllBanners: () => void calls.push('clearAllBanners'),
    },
    ...overrides,
  };
  return {
    sdk,
    calls,
    fireSettingsChange: () => settingsListeners.forEach((fn) => fn()),
    ad: () => adCallbacks,
  };
}

beforeEach(() => {
  __resetCrazyGames();
});

describe('initCrazyGames', () => {
  it('runs queued calls in order once init resolves', async () => {
    const { sdk, calls } = fakeSdk();
    const ready = initCrazyGames(() => sdk);
    loadingStart();
    gameplayStart();
    await ready;
    await gameplayStop();
    expect(calls).toEqual(['loadingStart', 'gameplayStart', 'gameplayStop']);
  });

  it('makes every call a no-op when the SDK is absent', async () => {
    await initCrazyGames(() => undefined);
    await expect(gameplayStart()).resolves.toBeUndefined();
  });

  it('makes every call a no-op when init rejects', async () => {
    const { sdk, calls } = fakeSdk({ init: () => Promise.reject(new Error('nope')) });
    await initCrazyGames(() => sdk);
    await gameplayStart();
    expect(calls).toEqual([]);
  });

  it('issues no SDK calls on a disabled domain', async () => {
    const { sdk, calls } = fakeSdk({ environment: 'disabled' });
    await initCrazyGames(() => sdk);
    await gameplayStart();
    expect(calls).toEqual([]);
  });

  it('works in local mode', async () => {
    const { sdk, calls } = fakeSdk({ environment: 'local' });
    await initCrazyGames(() => sdk);
    await gameplayStart();
    expect(calls).toEqual(['gameplayStart']);
  });

  it('survives a throwing SDK method and keeps running later calls', async () => {
    const { sdk, calls } = fakeSdk();
    sdk.game.gameplayStart = () => {
      throw new Error('boom');
    };
    await initCrazyGames(() => sdk);
    await gameplayStart();
    await gameplayStop();
    expect(calls).toEqual(['gameplayStop']);
  });
});

describe('requestMidgameAd', () => {
  it('resolves on adFinished and brackets the ad with start/end hooks', async () => {
    const { sdk, calls, ad } = fakeSdk();
    await initCrazyGames(() => sdk);
    const adStarted = vi.fn();
    const adEnded = vi.fn();
    const pending = requestMidgameAd({ adStarted, adEnded });
    await Promise.resolve();
    ad()?.adStarted?.();
    expect(adStarted).toHaveBeenCalledTimes(1);
    ad()?.adFinished?.();
    await pending;
    expect(adEnded).toHaveBeenCalledTimes(1);
    expect(calls).toContain('requestAd:midgame');
  });

  it('resolves on adError and still restores audio when the ad had started', async () => {
    const { sdk, ad } = fakeSdk();
    await initCrazyGames(() => sdk);
    const adEnded = vi.fn();
    const pending = requestMidgameAd({ adStarted: () => {}, adEnded });
    await Promise.resolve();
    ad()?.adStarted?.();
    ad()?.adError?.({ code: 'unfilled' });
    await pending;
    expect(adEnded).toHaveBeenCalledTimes(1);
  });

  it('does not call adEnded when the ad never started', async () => {
    const { sdk, ad } = fakeSdk();
    await initCrazyGames(() => sdk);
    const adEnded = vi.fn();
    const pending = requestMidgameAd({ adStarted: () => {}, adEnded });
    await Promise.resolve();
    ad()?.adError?.({ code: 'adCooldown' });
    await pending;
    expect(adEnded).not.toHaveBeenCalled();
  });

  it('resolves immediately when no SDK is available', async () => {
    await initCrazyGames(() => undefined);
    await expect(
      requestMidgameAd({ adStarted: () => {}, adEnded: () => {} }),
    ).resolves.toBeUndefined();
  });

  it('resolves via the watchdog when no callback ever fires', async () => {
    vi.useFakeTimers();
    try {
      const { sdk } = fakeSdk();
      sdk.ad.requestAd = () => {};
      await initCrazyGames(() => sdk);
      const adEnded = vi.fn();
      let settled = false;
      const pending = requestMidgameAd({ adStarted: () => {}, adEnded }).then(() => {
        settled = true;
      });
      await Promise.resolve();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(15_000);
      await pending;
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores a late second callback', async () => {
    const { sdk, ad } = fakeSdk();
    await initCrazyGames(() => sdk);
    const adEnded = vi.fn();
    const pending = requestMidgameAd({ adStarted: () => {}, adEnded });
    await Promise.resolve();
    ad()?.adStarted?.();
    ad()?.adFinished?.();
    ad()?.adError?.({ code: 'other' });
    await pending;
    expect(adEnded).toHaveBeenCalledTimes(1);
  });
});

describe('onPlatformMuteChange', () => {
  it('reports the current value and every later change', async () => {
    const { sdk, fireSettingsChange } = fakeSdk();
    await initCrazyGames(() => sdk);
    const seen: boolean[] = [];
    await onPlatformMuteChange((muted) => seen.push(muted));
    expect(seen).toEqual([false]);

    sdk.game.settings = { muteAudio: true };
    fireSettingsChange();
    expect(seen).toEqual([false, true]);
  });

  it('never fires when the SDK is unavailable', async () => {
    await initCrazyGames(() => undefined);
    const seen: boolean[] = [];
    await onPlatformMuteChange((muted) => seen.push(muted));
    expect(seen).toEqual([]);
  });
});
