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

/* ============================================================================
 * MULTI-ELEMENT HERO FLIP ENGINE (ios_liquid_glass_hero_music_player.tsx)
 * ============================================================================ */

interface RectSnap {
  left: number;
  top: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

interface HeroRects {
  shell: RectSnap | null;
  disc: RectSnap | null;
  title: RectSnap | null;
  play: RectSnap | null;
  next: RectSnap | null;
}

export interface MiniHeroAnchors {
  stage: HTMLElement | null;
  shell: HTMLElement | null;
  disc: HTMLElement | null;
  title: HTMLElement | null;
  play: HTMLElement | null;
  next: HTMLElement | null;
}

export interface ExpandedHeroAnchors {
  backdrop: HTMLElement | null;
  cardWrapper: HTMLElement | null;
  dockWrapper: HTMLElement | null;
  cardTopBar: HTMLElement | null;
  cardSubDetails: HTMLElement | null;
  shell: HTMLElement | null;
  disc: HTMLElement | null;
  title: HTMLElement | null;
  play: HTMLElement | null;
  next: HTMLElement | null;
}

export interface HeroOverlayRefs {
  overlay: HTMLElement | null;
  shell: HTMLElement | null;
  disc: HTMLElement | null;
  title: HTMLElement | null;
  play: HTMLElement | null;
  next: HTMLElement | null;
}

let miniHeroAnchors: MiniHeroAnchors | null = null;
let heroOverlayRefs: HeroOverlayRefs | null = null;
let pendingMiniSnapshot: HeroRects | null = null;
let activeHeroRafId = 0;
let heroCollapseCompleteCallback: (() => void) | null = null;

export function registerMiniHeroAnchors(anchors: MiniHeroAnchors | null): void {
  miniHeroAnchors = anchors;
}

export function registerHeroOverlayRefs(refs: HeroOverlayRefs | null): void {
  heroOverlayRefs = refs;
}

export function registerHeroCollapseCompleteCallback(cb: (() => void) | null): void {
  heroCollapseCompleteCallback = cb;
}

function measureHeroRect(el: HTMLElement | null): RectSnap | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return {
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    cx: r.left + r.width / 2,
    cy: r.top + r.height / 2,
  };
}

function captureRects(a: {
  shell: HTMLElement | null;
  disc: HTMLElement | null;
  title: HTMLElement | null;
  play: HTMLElement | null;
  next: HTMLElement | null;
}): HeroRects {
  return {
    shell: measureHeroRect(a.shell),
    disc: measureHeroRect(a.disc),
    title: measureHeroRect(a.title),
    play: measureHeroRect(a.play),
    next: measureHeroRect(a.next),
  };
}

export function captureMiniHeroSnapshot(): void {
  if (!miniHeroAnchors || typeof window === 'undefined') return;
  pendingMiniSnapshot = captureRects(miniHeroAnchors);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function applyRectTransform(
  el: HTMLElement | null,
  fromR: RectSnap | null,
  toR: RectSnap | null,
  t: number,
  radiusFrom: number,
  radiusTo: number,
  squashX = 1,
  squashY = 1
): void {
  if (!el || !fromR || !toR) return;
  const cx = lerpNum(fromR.cx, toR.cx, t);
  const cy = lerpNum(fromR.cy, toR.cy, t);
  const w = lerpNum(fromR.width, toR.width, t);
  const h = lerpNum(fromR.height, toR.height, t);
  const r = lerpNum(radiusFrom, radiusTo, t);

  el.style.width = `${w.toFixed(2)}px`;
  el.style.height = `${h.toFixed(2)}px`;
  el.style.borderRadius = `${r.toFixed(1)}px`;
  el.style.transform = `translate3d(${(cx - w / 2).toFixed(2)}px, ${(cy - h / 2).toFixed(2)}px, 0) scale(${squashX.toFixed(4)}, ${squashY.toFixed(4)})`;
}

export function runHeroExpandTransition(exp: ExpandedHeroAnchors): boolean {
  const from = pendingMiniSnapshot;
  pendingMiniSnapshot = null;
  if (!from || !heroOverlayRefs?.overlay || typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    if (miniHeroAnchors?.stage) miniHeroAnchors.stage.style.opacity = '1';
    return false;
  }

  const to = captureRects(exp);
  if (!from.shell || !to.shell || !from.disc || !to.disc || !from.title || !to.title || !from.play || !to.play || !from.next || !to.next) {
    if (miniHeroAnchors?.stage) miniHeroAnchors.stage.style.opacity = '1';
    return false;
  }

  if (activeHeroRafId) cancelAnimationFrame(activeHeroRafId);

  // Hide destination anchors immediately so only the flying Hero Ghosts are visible
  if (exp.disc) exp.disc.style.opacity = '0';
  if (exp.title) exp.title.style.opacity = '0';
  if (exp.play) exp.play.style.opacity = '0';
  if (exp.next) exp.next.style.opacity = '0';
  if (exp.cardWrapper) exp.cardWrapper.style.opacity = '0';
  if (exp.dockWrapper) exp.dockWrapper.style.opacity = '0';
  if (exp.cardTopBar) exp.cardTopBar.style.opacity = '0';
  if (exp.cardSubDetails) exp.cardSubDetails.style.opacity = '0';
  if (exp.backdrop) exp.backdrop.style.opacity = '0';
  if (miniHeroAnchors?.stage) miniHeroAnchors.stage.style.opacity = '0';

  let progress = 0;
  let velocity = 0;
  let lastNow = performance.now();
  const omegaStiff = 170;
  const omegaDamp = 26.2;

  const renderFrame = (t: number, vel: number) => {
    const clampedT = Math.max(0, Math.min(1, t));
    const speedStretch = Math.min(Math.abs(vel) * 0.045, 0.14);
    const shellScaleX = 1 - speedStretch * 0.24;
    const shellScaleY = 1 + speedStretch * 0.34;
    const arcWave = Math.sin(clampedT * Math.PI);

    if (exp.backdrop) {
      exp.backdrop.style.opacity = Math.min(1, clampedT * 1.45).toFixed(3);
    }

    const shellFromR = (from.shell?.height || 66) / 2;
    applyRectTransform(
      heroOverlayRefs?.shell || null,
      from.shell,
      to.shell,
      t,
      shellFromR,
      38,
      shellScaleX,
      shellScaleY
    );

    if (from.disc && to.disc) {
      applyRectTransform(
        heroOverlayRefs?.disc || null,
        { ...from.disc, cy: from.disc.cy - arcWave * 10 },
        to.disc,
        t,
        from.disc.width / 2,
        to.disc.width / 2,
        1 + speedStretch * 0.12,
        1 + speedStretch * 0.12
      );
    }

    if (heroOverlayRefs?.title && from.title && to.title) {
      const titleCx = lerpNum(from.title.cx, to.title.cx, t);
      const titleCy = lerpNum(from.title.cy, to.title.cy, t) - arcWave * 6;
      const fromScale = from.title.height / 28;
      const toScale = to.title.height / 28;
      const uniformTitleScale = lerpNum(fromScale, toScale, t);
      heroOverlayRefs.title.style.transform = `translate3d(${titleCx.toFixed(2)}px, ${titleCy.toFixed(2)}px, 0) translate(-50%, -50%) scale(${uniformTitleScale.toFixed(4)})`;
    }

    if (from.play && to.play) {
      applyRectTransform(
        heroOverlayRefs?.play || null,
        { ...from.play, cx: from.play.cx - arcWave * 16, cy: from.play.cy + arcWave * 8 },
        to.play,
        t,
        from.play.width / 2,
        to.play.width / 2,
        1 + speedStretch * 0.1,
        1 - speedStretch * 0.08
      );
    }

    if (from.next && to.next) {
      applyRectTransform(
        heroOverlayRefs?.next || null,
        { ...from.next, cx: from.next.cx + arcWave * 20, cy: from.next.cy + arcWave * 9 },
        to.next,
        t,
        from.next.width / 2,
        to.next.width / 2,
        1 + speedStretch * 0.1,
        1 - speedStretch * 0.08
      );
    }

    // Shell & dock crossfade smoothly in the final 45% of flight
    const shellReveal = Math.max(0, Math.min(1, (t - 0.52) / 0.44));
    if (exp.cardWrapper) exp.cardWrapper.style.opacity = shellReveal.toFixed(3);
    if (exp.dockWrapper) {
      const dockReveal = Math.max(0, Math.min(1, (t - 0.58) / 0.4));
      exp.dockWrapper.style.opacity = dockReveal.toFixed(3);
      exp.dockWrapper.style.transform = `translate3d(0, ${((1 - dockReveal) * 14).toFixed(2)}px, 0)`;
    }

    const detailPhase = Math.max(0, Math.min(1, (t - 0.45) / 0.55));
    const easedDetail = 1 - Math.pow(1 - detailPhase, 3);
    if (exp.cardTopBar) {
      exp.cardTopBar.style.opacity = easedDetail.toFixed(3);
      exp.cardTopBar.style.transform = `translate3d(0, ${((1 - easedDetail) * 10).toFixed(2)}px, 0)`;
    }
    if (exp.cardSubDetails) {
      exp.cardSubDetails.style.opacity = easedDetail.toFixed(3);
      exp.cardSubDetails.style.transform = `translate3d(0, ${((1 - easedDetail) * 16).toFixed(2)}px, 0)`;
    }
  };

  // Position all ghosts synchronously at t = 0 BEFORE revealing overlay (prevents 1-frame (0,0) flash)
  renderFrame(0, 0);
  heroOverlayRefs.overlay.style.opacity = '1';

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    const subSteps = 2;
    const subDt = dt / subSteps;
    for (let step = 0; step < subSteps; step++) {
      const force = (1 - progress) * omegaStiff - velocity * omegaDamp;
      velocity += force * subDt;
      progress += velocity * subDt;
    }

    renderFrame(progress, velocity);

    const t = progress;
    if (Math.abs(1 - t) < 0.004 && Math.abs(velocity) < 0.015) {
      activeHeroRafId = 0;
      if (heroOverlayRefs?.overlay) heroOverlayRefs.overlay.style.opacity = '0';
      if (exp.disc) exp.disc.style.opacity = '1';
      if (exp.title) exp.title.style.opacity = '1';
      if (exp.play) exp.play.style.opacity = '1';
      if (exp.next) exp.next.style.opacity = '1';
      if (exp.cardWrapper) exp.cardWrapper.style.opacity = '1';
      if (exp.dockWrapper) {
        exp.dockWrapper.style.opacity = '1';
        exp.dockWrapper.style.transform = 'translate3d(0, 0, 0)';
      }
      if (exp.cardTopBar) {
        exp.cardTopBar.style.opacity = '1';
        exp.cardTopBar.style.transform = 'translate3d(0, 0, 0)';
      }
      if (exp.cardSubDetails) {
        exp.cardSubDetails.style.opacity = '1';
        exp.cardSubDetails.style.transform = 'translate3d(0, 0, 0)';
      }
      if (exp.backdrop) exp.backdrop.style.opacity = '1';
      if (miniHeroAnchors?.stage) miniHeroAnchors.stage.style.opacity = '1';
      return;
    }

    activeHeroRafId = requestAnimationFrame(tick);
  };

  activeHeroRafId = requestAnimationFrame(tick);
  return true;
}

export function runHeroCollapseTransition(exp: ExpandedHeroAnchors): boolean {
  if (!miniHeroAnchors || !heroOverlayRefs?.overlay || typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;

  const from = captureRects(exp);
  const to = captureRects(miniHeroAnchors);
  if (!from.shell || !to.shell || !from.disc || !to.disc || !from.title || !to.title || !from.play || !to.play || !from.next || !to.next) {
    return false;
  }

  if (activeHeroRafId) cancelAnimationFrame(activeHeroRafId);

  // Hide both live card & mini-player anchors while the 5 ghosts fly down
  if (exp.cardWrapper) exp.cardWrapper.style.opacity = '0';
  if (exp.dockWrapper) exp.dockWrapper.style.opacity = '0';
  if (miniHeroAnchors.disc) miniHeroAnchors.disc.style.opacity = '0';
  if (miniHeroAnchors.title) miniHeroAnchors.title.style.opacity = '0';
  if (miniHeroAnchors.play) miniHeroAnchors.play.style.opacity = '0';
  if (miniHeroAnchors.next) miniHeroAnchors.next.style.opacity = '0';
  if (miniHeroAnchors.stage) miniHeroAnchors.stage.style.opacity = '0';

  let progress = 0;
  let velocity = 0;
  let lastNow = performance.now();
  let impactTriggered = false;
  const omegaStiff = 210;
  const omegaDamp = 25.5;

  const renderFrame = (t: number, vel: number) => {
    const clampedT = Math.max(0, Math.min(1, t));
    const speedStretch = Math.min(Math.abs(vel) * 0.045, 0.14);
    const shellScaleX = 1 - speedStretch * 0.24;
    const shellScaleY = 1 + speedStretch * 0.34;
    const arcWave = Math.sin(clampedT * Math.PI);

    if (exp.backdrop) {
      exp.backdrop.style.opacity = Math.max(0, 1 - clampedT * 1.35).toFixed(3);
    }

    const shellToR = (to.shell?.height || 66) / 2;
    applyRectTransform(
      heroOverlayRefs?.shell || null,
      from.shell,
      to.shell,
      t,
      38,
      shellToR,
      shellScaleX,
      shellScaleY
    );

    if (from.disc && to.disc) {
      applyRectTransform(
        heroOverlayRefs?.disc || null,
        { ...from.disc, cy: from.disc.cy - arcWave * 10 },
        to.disc,
        t,
        from.disc.width / 2,
        to.disc.width / 2,
        1 + speedStretch * 0.12,
        1 + speedStretch * 0.12
      );
    }

    if (heroOverlayRefs?.title && from.title && to.title) {
      const titleCx = lerpNum(from.title.cx, to.title.cx, t);
      const titleCy = lerpNum(from.title.cy, to.title.cy, t) - arcWave * 6;
      const fromScale = from.title.height / 28;
      const toScale = to.title.height / 28;
      const uniformTitleScale = lerpNum(fromScale, toScale, t);
      heroOverlayRefs.title.style.transform = `translate3d(${titleCx.toFixed(2)}px, ${titleCy.toFixed(2)}px, 0) translate(-50%, -50%) scale(${uniformTitleScale.toFixed(4)})`;
    }

    if (from.play && to.play) {
      applyRectTransform(
        heroOverlayRefs?.play || null,
        { ...from.play, cx: from.play.cx - arcWave * 16, cy: from.play.cy + arcWave * 8 },
        to.play,
        t,
        from.play.width / 2,
        to.play.width / 2,
        1 + speedStretch * 0.1,
        1 - speedStretch * 0.08
      );
    }

    if (from.next && to.next) {
      applyRectTransform(
        heroOverlayRefs?.next || null,
        { ...from.next, cx: from.next.cx + arcWave * 20, cy: from.next.cy + arcWave * 9 },
        to.next,
        t,
        from.next.width / 2,
        to.next.width / 2,
        1 + speedStretch * 0.1,
        1 - speedStretch * 0.08
      );
    }

    // Mini-player pill re-materializes smoothly in final 38% of descent
    const miniReveal = Math.max(0, Math.min(1, (t - 0.62) / 0.35));
    if (miniHeroAnchors?.stage) {
      miniHeroAnchors.stage.style.opacity = miniReveal.toFixed(3);
    }

    if (!impactTriggered && t >= 0.88) {
      impactTriggered = true;
      const impactMomentum = Math.max(0.14, Math.min(0.28, Math.abs(vel) * 0.14));
      triggerMiniPlayerCatchBounce(impactMomentum);
    }
  };

  // Position all ghosts synchronously at t = 0 BEFORE revealing overlay (prevents 1-frame (0,0) flash)
  renderFrame(0, 0);
  heroOverlayRefs.overlay.style.opacity = '1';

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    const subSteps = 2;
    const subDt = dt / subSteps;
    for (let step = 0; step < subSteps; step++) {
      const force = (1 - progress) * omegaStiff - velocity * omegaDamp;
      velocity += force * subDt;
      progress += velocity * subDt;
    }

    renderFrame(progress, velocity);
    const t = progress;
    if (Math.abs(1 - t) < 0.004 && Math.abs(velocity) < 0.015) {
      activeHeroRafId = 0;
      if (heroOverlayRefs?.overlay) heroOverlayRefs.overlay.style.opacity = '0';
      if (miniHeroAnchors?.disc) miniHeroAnchors.disc.style.opacity = '1';
      if (miniHeroAnchors?.title) miniHeroAnchors.title.style.opacity = '1';
      if (miniHeroAnchors?.play) miniHeroAnchors.play.style.opacity = '1';
      if (miniHeroAnchors?.next) miniHeroAnchors.next.style.opacity = '1';
      if (miniHeroAnchors?.stage) miniHeroAnchors.stage.style.opacity = '1';
      heroCollapseCompleteCallback?.();
      return;
    }

    activeHeroRafId = requestAnimationFrame(tick);
  };

  activeHeroRafId = requestAnimationFrame(tick);
  return true;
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
