/**
 * The only module that talks to the CrazyGames SDK.
 *
 * Everything here is best-effort: the game must play identically with no SDK,
 * on a domain where the SDK refuses to run, or behind an adblocker. Nothing in
 * the game ever awaits these calls.
 */

export type CrazyEnvironment = 'uninitialized' | 'local' | 'crazygames' | 'disabled';

export interface CrazyAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

export interface CrazySdk {
  environment: CrazyEnvironment;
  init(): Promise<void>;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(listener: () => void): void;
    removeSettingsChangeListener?(listener: () => void): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks: CrazyAdCallbacks): void;
  };
  banner: {
    requestResponsiveBanner(containerId: string): Promise<void>;
    clearAllBanners(): void;
  };
}

/** Where the SDK is found. Swapped out in tests. */
export type SdkAccessor = () => CrazySdk | undefined;

/**
 * If an ad reports neither finish nor error within this window, we carry on
 * anyway. The platform docs do not ask for this, but a silent callback would
 * otherwise strand the player behind a disabled Continue button forever.
 */
const AD_WATCHDOG_MS = 15_000;

const SDK_SCRIPT_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';

const defaultAccessor: SdkAccessor = () =>
  (globalThis as { CrazyGames?: { SDK?: CrazySdk } }).CrazyGames?.SDK;

let sdk: CrazySdk | undefined;
let usable = false;
/** Serialises every call behind init, so nothing is lost or reordered. */
let queue: Promise<void> = Promise.resolve();

/** Test seam. */
export function __resetCrazyGames(): void {
  sdk = undefined;
  usable = false;
  queue = Promise.resolve();
}

/**
 * Kicked off once at module load. Never awaited by the game: on a domain that
 * is neither localhost nor CrazyGames the SDK waits ~7s before giving up, and
 * the loading bar must not sit on that.
 */
export function initCrazyGames(accessor: SdkAccessor = defaultAccessor): Promise<void> {
  queue = (async () => {
    const candidate = accessor();
    if (!candidate) {
      return;
    }
    try {
      await candidate.init();
    } catch {
      return;
    }
    // Outside these two the SDK's own methods throw, so we never call them.
    if (candidate.environment !== 'local' && candidate.environment !== 'crazygames') {
      return;
    }
    sdk = candidate;
    usable = true;
  })();
  return queue;
}

function enqueue(run: (active: CrazySdk) => void): Promise<void> {
  queue = queue.then(() => {
    if (!usable || !sdk) {
      return;
    }
    try {
      run(sdk);
    } catch {
      // One failed SDK call must not break the ones after it.
    }
  });
  return queue;
}

export const loadingStart = (): Promise<void> => enqueue((s) => s.game.loadingStart());
export const loadingStop = (): Promise<void> => enqueue((s) => s.game.loadingStop());
export const gameplayStart = (): Promise<void> => enqueue((s) => s.game.gameplayStart());
export const gameplayStop = (): Promise<void> => enqueue((s) => s.game.gameplayStop());

/** Mounts a responsive banner into an existing container element. */
export const showBanner = (containerId: string): Promise<void> =>
  enqueue((s) => {
    // bannerCooldown and unfilled are normal; the screen just shows no ad.
    void s.banner.requestResponsiveBanner(containerId).catch(() => {});
  });

export const clearBanners = (): Promise<void> => enqueue((s) => s.banner.clearAllBanners());

/**
 * Reports the platform's mute setting now and whenever it changes. The docs
 * require this setting to take priority over the game's own audio toggle.
 */
export function onPlatformMuteChange(listener: (muted: boolean) => void): Promise<void> {
  return enqueue((s) => {
    const report = () => listener(Boolean(s.game.settings?.muteAudio));
    report();
    s.game.addSettingsChangeListener?.(report);
  });
}

/**
 * Requests a midgame ad and resolves once it is over, however it ended.
 *
 * Never rejects, and always resolves: on adFinished, on adError (including the
 * platform's own adCooldown when a request comes too soon), when no SDK is
 * available, or via the watchdog. `adEnded` fires only if `adStarted` did, so
 * the caller never restores audio it did not silence.
 */
export function requestMidgameAd(hooks: {
  adStarted: () => void;
  adEnded: () => void;
}): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    let started = false;

    const settle = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(watchdog);
      if (started) {
        hooks.adEnded();
      }
      resolve();
    };

    const watchdog = setTimeout(settle, AD_WATCHDOG_MS);

    if (!usable || !sdk) {
      settle();
      return;
    }

    try {
      sdk.ad.requestAd('midgame', {
        adStarted: () => {
          started = true;
          hooks.adStarted();
        },
        adFinished: settle,
        adError: settle,
      });
    } catch {
      settle();
    }
  });
}

export { SDK_SCRIPT_URL };
