// Official Boxity SDK integration. The SDK is a global (window.Legion.SDK) loaded
// from https://sdk.bloxity.io — when the game runs outside the portal (local
// preview, standalone) every call below degrades to a safe no-op.

type AnyFn = (...args: unknown[]) => unknown;

export interface BoxitySdk {
  init(options?: Record<string, unknown>): Promise<void> | void;
  game?: {
    loadingStep?(message: string): void;
    loadingEnd?(): void;
    gameplayStart?(): void;
    updateRoom?(roomId: string, partyId?: string): void;
  };
  player?: {
    onEvent?(callback: (event: string, data: unknown) => void): () => void;
  };
  portal?: {
    showMenu?(lockCursorOnResume?: boolean): void;
    isEmbeddedInLegion?(): boolean;
  };
}

declare global {
  interface Window {
    Legion?: { SDK?: BoxitySdk };
  }
}

let sdkReady = false;

export function getSdk(): BoxitySdk | null {
  return window.Legion?.SDK ?? null;
}

export async function initBoxity(): Promise<BoxitySdk | null> {
  const sdk = getSdk();
  if (!sdk || sdkReady) return sdk;
  try {
    await sdk.init();
    sdkReady = true;
  } catch (err) {
    console.warn('[Boxity] SDK init failed, running standalone:', err);
    return null;
  }
  return sdk;
}

export function loadingStep(message: string): void {
  getSdk()?.game?.loadingStep?.(message);
}

export function loadingEnd(): void {
  getSdk()?.game?.loadingEnd?.();
}

// Escape must open the portal's own pause menu when embedded; outside the
// portal the game simply ignores it (there is no game pause UI).
export function openPortalMenu(): void {
  getSdk()?.portal?.showMenu?.(true);
}

export function onRespawnRequest(callback: () => void): void {
  getSdk()?.player?.onEvent?.((event: string) => {
    if (event === 'respawn_request') callback();
  });
}
