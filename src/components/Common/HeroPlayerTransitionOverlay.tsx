import React, { useEffect, useRef } from 'react';
import { Disc3, Pause, Play, SkipForward } from 'lucide-react';
import { usePlayback } from '../../context/PlaybackContext';
import { useTheme } from '../../context/ThemeContext';
import { registerHeroOverlayRefs } from '../../utils/motion';

/**
 * Shared-Element Hero Ghost Overlay matching ios_liquid_glass_hero_music_player.tsx.
 * Renders 5 GPU-composited flying ghosts (Shell, Disc, Title, Play, Next) above
 * both the mini-player and full player during expand/collapse transitions.
 */
export const HeroPlayerTransitionOverlay: React.FC = () => {
  const { currentTrack, isPlaying } = usePlayback();
  const { isFrost, isAurora } = useTheme();

  const overlayRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const playRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registerHeroOverlayRefs({
      overlay: overlayRef.current,
      shell: shellRef.current,
      disc: discRef.current,
      title: titleRef.current,
      play: playRef.current,
      next: nextRef.current,
    });
    return () => registerHeroOverlayRefs(null);
  }, []);

  if (!currentTrack) return null;

  const artworkUrl = currentTrack.album.images[0]?.url;
  const useDarkInk = isFrost;

  return (
    <div
      ref={overlayRef}
      style={{ opacity: 0 }}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
    >
      {/* Flying Liquid Glass Shell Ghost */}
      <div
        ref={shellRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          transformOrigin: 'center center',
          willChange: 'transform',
          backdropFilter: 'blur(18px) saturate(190%)',
          WebkitBackdropFilter: 'blur(18px) saturate(190%)',
          boxShadow: useDarkInk
            ? 'inset 0 1.5px 1px rgba(255,255,255,0.95), 0 24px 52px -12px rgba(15,23,42,0.28)'
            : 'inset 0 1.5px 1.5px rgba(255,255,255,0.75), 0 28px 60px -14px rgba(0,0,0,0.6)',
        }}
        className={`border ${
          isFrost
            ? 'border-white/85 bg-white/35'
            : isAurora
            ? 'border-white/60 bg-white/15'
            : 'border-white/35 bg-white/10'
        }`}
      />

      {/* Flying Shared Album Art / Spatial Vinyl Disc */}
      <div
        ref={discRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          transformOrigin: 'center center',
          willChange: 'transform',
        }}
        className="flex items-center justify-center"
      >
        <div className="w-full h-full rounded-full bg-gradient-to-tr from-rose-400 via-amber-300 to-fuchsia-500 p-[3px] shadow-2xl flex items-center justify-center">
          <div
            className={`w-full h-full rounded-full flex items-center justify-center relative overflow-hidden backdrop-blur-md ${
              isFrost ? 'bg-white/75' : 'bg-slate-950/65'
            }`}
          >
            {artworkUrl && (
              <img
                src={artworkUrl}
                alt={currentTrack.name}
                className="absolute inset-0 w-full h-full object-cover opacity-65"
              />
            )}
            <Disc3
              className={`w-1/2 h-1/2 relative z-10 ${
                isFrost ? 'text-slate-900/85' : 'text-white/95'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Flying Shared Song Title (Uniformly scaled from center anchor) */}
      <div
        ref={titleRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          transformOrigin: 'center center',
          willChange: 'transform',
        }}
        className={`text-xl font-bold tracking-tight whitespace-nowrap select-none ${
          useDarkInk ? 'text-slate-950' : 'text-white'
        }`}
      >
        {currentTrack.name}
      </div>

      {/* Flying Shared Play/Pause Button */}
      <div
        ref={playRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          transformOrigin: 'center center',
          willChange: 'transform',
          backdropFilter: 'blur(14px) saturate(185%)',
          WebkitBackdropFilter: 'blur(14px) saturate(185%)',
        }}
        className={`rounded-full flex items-center justify-center shadow-lg border ${
          useDarkInk
            ? 'bg-white/70 border-white text-slate-950'
            : 'bg-white/25 border-white/60 text-white'
        }`}
      >
        {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
      </div>

      {/* Flying Shared Next Button */}
      <div
        ref={nextRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          transformOrigin: 'center center',
          willChange: 'transform',
          backdropFilter: 'blur(14px) saturate(185%)',
          WebkitBackdropFilter: 'blur(14px) saturate(185%)',
        }}
        className={`rounded-full flex items-center justify-center shadow-lg border ${
          useDarkInk
            ? 'bg-white/60 border-white/90 text-slate-950'
            : 'bg-white/20 border-white/50 text-white'
        }`}
      >
        <SkipForward className="w-4 h-4" />
      </div>
    </div>
  );
};
