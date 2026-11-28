import { AppView } from '../types/spotify';

export interface TransitionOrigin {
  rect: DOMRect;
  imageUrl?: string;
  timestamp: number;
}

let pendingOrigin: TransitionOrigin | null = null;
let miniPlayerArtworkEl: HTMLElement | null = null;
let miniPlayerContainerEl: HTMLElement | null = null;
let miniPlayerBounceEl: HTMLElement | null = null;
let miniPlayerCatchCallback: ((impactMomentum?: number) => void) | null = null;

/**
 * Registers an optional physics-loop callback (e.g. VelvetMetaballVolumeMiniPlayer's
 * 60fps spring impulse) to fire when the full player lands back into the mini-player.
 */
export function registerMiniPlayerCatchCallback(
  cb: ((impactMomentum?: number) => void) | null
): void {
  miniPlayerCatchCallback = cb;
}

/**
 * Registers the mini-player's outer pill container so the full player can
 * morph out of it on open and collapse back into it on close.
 */
export function registerMiniPlayerContainer(
  el: HTMLElement | null,
  bounceEl: HTMLElement | null = el
): void {
  miniPlayerContainerEl = el;
  miniPlayerBounceEl = bounceEl;
}

/**
 * Plays a tactile squash-and-rebound "catch" bounce on the mini-player
 * right as the collapsing full player lands back into it.
 */
export function triggerMiniPlayerCatchBounce(impactMomentum = 0.16): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (miniPlayerCatchCallback) {
      miniPlayerCatchCallback(impactMomentum);
      return;
    }
    const target = miniPlayerBounceEl || miniPlayerContainerEl;
    if (!target) return;
    target.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)', offset: 0 },
        { transform: 'translate3d(0, 3.5px, 0) scale3d(1.038, 0.925, 1)', offset: 0.32 },
        { transform: 'translate3d(0, -1.5px, 0) scale3d(0.985, 1.022, 1)', offset: 0.68 },
        { transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)', offset: 1 },
      ],
      {
        duration: 320,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'none',
      }
    );
  } catch {
    // Graceful no-op
  }
}

export function hasMiniPlayerContainer(): boolean {
  if (!miniPlayerContainerEl || typeof window === 'undefined') return false;
  try {
    const r = miniPlayerContainerEl.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  } catch {
    return false;
  }
}

/**
 * Critically-damped Hero Container Transform (Open): expands the full player sheet
 * directly from the mini-player pill bounds using the spring constants from
 * ios_liquid_glass_hero_music_player.tsx (omegaStiff: 170, omegaDamp: 26.2) with
 * aerodynamic elongation and GPU-composited clip-path + transform.
 */
export function runContainerOpenFromMiniPlayer(sheetEl: HTMLElement | null): boolean {
  if (!sheetEl || !miniPlayerContainerEl || typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    const pill = miniPlayerContainerEl.getBoundingClientRect();
    const sheet = sheetEl.getBoundingClientRect();
    if (pill.width <= 0 || pill.height <= 0 || sheet.width <= 0 || sheet.height <= 0) return false;

    const dx = pill.left + pill.width / 2 - (sheet.left + sheet.width / 2);
    const dy = pill.top + pill.height / 2 - (sheet.top + sheet.height / 2);
    const topStart = Math.max(0, pill.top - sheet.top);
    const rightStart = Math.max(0, sheet.right - pill.right);
    const bottomStart = Math.max(0, sheet.bottom - pill.bottom);
    const leftStart = Math.max(0, pill.left - sheet.left);
    const radiusStart = Math.min(36, Math.round(pill.height / 2));

    let progress = 0;
    let velocity = 0;
    let lastNow = performance.now();
    let rafId = 0;
    const omegaStiff = 170;
    const omegaDamp = 26.2;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const subDt = dt / 2;
      for (let i = 0; i < 2; i++) {
        const force = (1 - progress) * omegaStiff - velocity * omegaDamp;
        velocity += force * subDt;
        progress += velocity * subDt;
      }

      const t = Math.max(0, Math.min(1.06, progress));
      const inv = 1 - Math.min(1, t);
      const speedStretch = Math.min(Math.abs(velocity) * 0.04, 0.12);
      const scaleX = (1 - speedStretch * 0.22) * (1 - inv * 0.05);
      const scaleY = (1 + speedStretch * 0.3) * (1 - inv * 0.05);

      sheetEl.style.clipPath = `inset(${(topStart * inv).toFixed(1)}px ${(rightStart * inv).toFixed(1)}px ${(bottomStart * inv).toFixed(1)}px ${(leftStart * inv).toFixed(1)}px round ${(radiusStart * inv).toFixed(1)}px)`;
      sheetEl.style.transform = `translate3d(${(dx * 0.14 * inv).toFixed(1)}px, ${(dy * 0.14 * inv).toFixed(1)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      sheetEl.style.opacity = Math.min(1, 0.45 + Math.min(1, t) * 0.55).toFixed(3);

      if (Math.abs(1 - progress) < 0.004 && Math.abs(velocity) < 0.015) {
        sheetEl.style.clipPath = '';
        sheetEl.style.transform = '';
        sheetEl.style.opacity = '';
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    void rafId;
    return true;
  } catch {
    return false;
  }
}

/**
 * Critically-damped Hero Container Transform (Close): collapses the full player sheet
 * back into the mini-player pill bounds (omegaStiff: 210, omegaDamp: 25.5) and fires
 * the kinetic impact reaction on the mini-player at t >= 0.88.
 */
export function runContainerCloseToMiniPlayer(sheetEl: HTMLElement | null): boolean {
  if (!sheetEl || !miniPlayerContainerEl || typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    const pill = miniPlayerContainerEl.getBoundingClientRect();
    const sheet = sheetEl.getBoundingClientRect();
    if (pill.width <= 0 || pill.height <= 0 || sheet.width <= 0 || sheet.height <= 0) return false;

    const dx = pill.left + pill.width / 2 - (sheet.left + sheet.width / 2);
    const dy = pill.top + pill.height / 2 - (sheet.top + sheet.height / 2);
    const topEnd = Math.max(0, pill.top - sheet.top);
    const rightEnd = Math.max(0, sheet.right - pill.right);
    const bottomEnd = Math.max(0, sheet.bottom - pill.bottom);
    const leftEnd = Math.max(0, pill.left - sheet.left);
    const radiusEnd = Math.min(36, Math.round(pill.height / 2));

    let progress = 0;
    let velocity = 0;
    let lastNow = performance.now();
    let impactTriggered = false;
    const omegaStiff = 210;
    const omegaDamp = 25.5;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const subDt = dt / 2;
      for (let i = 0; i < 2; i++) {
        const force = (1 - progress) * omegaStiff - velocity * omegaDamp;
        velocity += force * subDt;
        progress += velocity * subDt;
      }

      const t = Math.max(0, Math.min(1, progress));
      const speedStretch = Math.min(Math.abs(velocity) * 0.04, 0.12);
      const scaleX = (1 - speedStretch * 0.22) * (1 - t * 0.06);
      const scaleY = (1 + speedStretch * 0.3) * (1 - t * 0.06);

      sheetEl.style.clipPath = `inset(${(topEnd * t).toFixed(1)}px ${(rightEnd * t).toFixed(1)}px ${(bottomEnd * t).toFixed(1)}px ${(leftEnd * t).toFixed(1)}px round ${(radiusEnd * t).toFixed(1)}px)`;
      sheetEl.style.transform = `translate3d(${(dx * 0.14 * t).toFixed(1)}px, ${(dy * 0.14 * t).toFixed(1)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      sheetEl.style.opacity = Math.max(0.08, 1 - t * 0.92).toFixed(3);

      if (!impactTriggered && t >= 0.86) {
        impactTriggered = true;
        const impactMomentum = Math.max(0.14, Math.min(0.26, Math.abs(velocity) * 0.12));
        triggerMiniPlayerCatchBounce(impactMomentum);
      }

      if (Math.abs(1 - progress) < 0.006 && Math.abs(velocity) < 0.02) {
        return;
      }
      requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
    return true;
  } catch {
    return false;
  }
}

/**
 * Registers the mini-player's left artwork element so closing the full player
 * can run a reverse shared-element FLIP back into it.
 */
export function registerMiniPlayerArtwork(el: HTMLElement | null): void {
  miniPlayerArtworkEl = el;
}

/**
 * Runs a reverse GPU-composited FLIP animation from the full player artwork
 * back into the mini-player's left artwork slot.
 */
export function runFlipToMiniPlayer(sourceEl: HTMLElement | null): void {
  if (!sourceEl || !miniPlayerArtworkEl || typeof window === 'undefined') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const src = sourceEl.getBoundingClientRect();
    const dest = miniPlayerArtworkEl.getBoundingClientRect();
    if (src.width <= 0 || src.height <= 0 || dest.width <= 0 || dest.height <= 0) return;

    const dx = dest.left + dest.width / 2 - (src.left + src.width / 2);
    // Account for the parent sheet's ~48px downward exit travel
    const dy = dest.top + dest.height / 2 - (src.top + src.height / 2) - 44;
    const sx = Math.max(0.15, Math.min(1.5, dest.width / src.width));
    const sy = Math.max(0.15, Math.min(1.5, dest.height / src.height));

    sourceEl.animate(
      [
        {
          transform: 'translate3d(0, 0, 0) scale(1, 1)',
          opacity: 1,
        },
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
          opacity: 0.7,
        },
      ],
      {
        duration: 245,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        fill: 'forwards',
      }
    );
  } catch {
    // Graceful no-op
  }
}

/**
 * Captures the bounding rectangle of the clicked album/playlist artwork (or card)
 * so the destination hero cover can smoothly FLIP-glide from it.
 */
export function captureTransitionOrigin(
  containerEl?: HTMLElement | null,
  imageUrl?: string
): void {
  if (!containerEl || typeof window === 'undefined') return;
  try {
    const imgEl = containerEl.querySelector('img');
    const target = imgEl || containerEl;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pendingOrigin = {
      rect,
      imageUrl,
      timestamp: Date.now(),
    };
  } catch {
    pendingOrigin = null;
  }
}

export function consumeTransitionOrigin(expectedImageUrl?: string): TransitionOrigin | null {
  const current = pendingOrigin;
  pendingOrigin = null;
  if (!current) return null;
  if (Date.now() - current.timestamp > 1500) return null;
  if (expectedImageUrl && current.imageUrl && current.imageUrl !== expectedImageUrl) {
    // Still allow card-level origin if exact URL differs slightly, otherwise use rect cleanly
    return current;
  }
  return current;
}

/**
 * Runs a GPU-composited FLIP animation (transform + opacity only) from originRect to targetEl.
 */
export function runFlipCoverAnimation(
  targetEl: HTMLElement | null,
  origin: TransitionOrigin | null
): void {
  if (!targetEl || !origin || typeof window === 'undefined') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const dest = targetEl.getBoundingClientRect();
    if (dest.width <= 0 || dest.height <= 0) return;

    const dx = origin.rect.left + origin.rect.width / 2 - (dest.left + dest.width / 2);
    const dy = origin.rect.top + origin.rect.height / 2 - (dest.top + dest.height / 2);
    const sx = Math.max(0.25, Math.min(2.0, origin.rect.width / dest.width));
    const sy = Math.max(0.25, Math.min(2.0, origin.rect.height / dest.height));

    if (Math.abs(dx) < 4 && Math.abs(dy) < 4 && Math.abs(sx - 1) < 0.05) return;

    targetEl.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
          opacity: 0.72,
        },
        {
          transform: 'translate3d(0, 0, 0) scale(1, 1)',
          opacity: 1,
        },
      ],
      {
        duration: 340,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'both',
      }
    );
  } catch {
    // Graceful no-op if Web Animations API is unavailable
  }
}

const ROUTE_ORDER: Record<AppView, number> = {
  home: 0,
  search: 1,
  library: 2,
  playlist: 3,
  downloader: 4,
  about: 4,
};

export function getRouteTransitionClass(fromView: AppView, toView: AppView): string {
  if (fromView === toView) return 'anim-page-fade';
  if (toView === 'playlist' || toView === 'downloader' || toView === 'about') {
    return 'anim-page-forward';
  }
  if (fromView === 'playlist' || fromView === 'downloader' || fromView === 'about') {
    return 'anim-page-back';
  }
  return ROUTE_ORDER[toView] >= ROUTE_ORDER[fromView] ? 'anim-page-right' : 'anim-page-left';
}

let prefetched = false;

/**
 * Warms lazy route JS chunks during idle time after initial paint so view switches
 * animate cleanly on first tap without flashing a Suspense spinner.
 */
export function prefetchRouteChunks(): void {
  if (prefetched || typeof window === 'undefined') return;
  prefetched = true;
  const run = () => {
    void Promise.allSettled([
      import('../components/Search/SearchRoute'),
      import('../components/Playlist/PlaylistRoute'),
      import('../components/Library/LibraryRoute'),
      import('../components/Mobile/MobileNowPlaying'),
      import('../components/Downloader/DownloaderRoute'),
      import('../components/About/AboutRoute'),
    ]);
  };
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(run, { timeout: 1500 });
  } else {
    setTimeout(run, 900);
  }
}
