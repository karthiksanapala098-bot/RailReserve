import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { CINEMATIC_RAIL_SCENES } from '../utils/format';

interface CinematicTrain3DProps {
  mood?: 'golden' | 'night';
  className?: string;
}

interface HeadlightSpec {
  left: string;
  top: string;
  size: string;
  color: string;
  opacity: number;
  beam?: {
    angleDeg: number;
    length: string;
    spread: string;
  };
}

interface CinematicShot {
  id: 'distant' | 'closeup' | 'coaches' | 'night';
  label: string;
  region: string;
  src: string;
  alt: string;
  desktopPos: string;
  mobilePos: string;
  origin: string;
  startScale: number;
  endScale: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  durationMs: number;
  headlights: HeadlightSpec[];
  mistZone: { left: string; top: string; width: string; height: string };
  hasSunbeam: boolean;
  nightFilter?: string;
}

const ALL_SHOTS: CinematicShot[] = [
  {
    id: 'distant',
    label: 'Distant Approach',
    region: 'Western Ghats Viaduct',
    src: CINEMATIC_RAIL_SCENES.distant,
    alt: 'Photorealistic modern Indian express train approaching over a stone viaduct beside a towering Western Ghats waterfall at sunrise',
    desktopPos: '65% 58%',
    mobilePos: '72% 68%',
    origin: '71% 70%',
    startScale: 1.0,
    endScale: 1.24,
    startX: 0,
    startY: 0,
    endX: -1.4,
    endY: -0.8,
    durationMs: 7600,
    headlights: [
      {
        left: '70.5%',
        top: '62.5%',
        size: '9rem',
        color: 'rgba(255, 244, 210, 0.92)',
        opacity: 0.72,
      },
      {
        left: '68.6%',
        top: '71.5%',
        size: '6rem',
        color: 'rgba(255, 232, 180, 0.85)',
        opacity: 0.6,
      },
    ],
    mistZone: { left: '26%', top: '34%', width: '36%', height: '48%' },
    hasSunbeam: true,
    nightFilter: 'brightness(0.72) contrast(1.08) saturate(0.78) hue-rotate(12deg)',
  },
  {
    id: 'closeup',
    label: 'Head-On Arrival',
    region: 'Mountain Express Line',
    src: CINEMATIC_RAIL_SCENES.closeup,
    alt: 'Close-up photorealistic front nose of an Indian Vande Bharat express train rushing towards the viewer along steel mountain tracks at golden hour',
    desktopPos: '62% 42%',
    mobilePos: '67% 36%',
    origin: '67% 40%',
    startScale: 1.02,
    endScale: 1.21,
    startX: 0.8,
    startY: 0.4,
    endX: -1.2,
    endY: -0.3,
    durationMs: 7400,
    headlights: [
      {
        left: '53.8%',
        top: '44.5%',
        size: '13rem',
        color: 'rgba(255, 246, 214, 0.95)',
        opacity: 0.78,
        beam: { angleDeg: 148, length: '28rem', spread: '8rem' },
      },
      {
        left: '68.5%',
        top: '42.0%',
        size: '15rem',
        color: 'rgba(255, 249, 224, 0.98)',
        opacity: 0.84,
        beam: { angleDeg: 158, length: '34rem', spread: '9rem' },
      },
      {
        left: '70.5%',
        top: '13.5%',
        size: '10rem',
        color: 'rgba(255, 244, 200, 0.82)',
        opacity: 0.6,
      },
    ],
    mistZone: { left: '20%', top: '24%', width: '34%', height: '42%' },
    hasSunbeam: true,
    nightFilter: 'brightness(0.75) contrast(1.06) saturate(0.8)',
  },
  {
    id: 'coaches',
    label: 'Coaches Across Gorge',
    region: 'Himalayan Valley Bridge',
    src: CINEMATIC_RAIL_SCENES.coaches,
    alt: 'Connected modern Indian Railways passenger coaches sweeping across a curved stone mountain viaduct above a turquoise waterfall river at sunrise',
    desktopPos: '54% 52%',
    mobilePos: '58% 54%',
    origin: '54% 54%',
    startScale: 1.03,
    endScale: 1.15,
    startX: 2.0,
    startY: 0.4,
    endX: -2.2,
    endY: -0.5,
    durationMs: 7400,
    headlights: [],
    mistZone: { left: '6%', top: '20%', width: '40%', height: '48%' },
    hasSunbeam: true,
    nightFilter: 'brightness(0.74) contrast(1.08) saturate(0.75)',
  },
  {
    id: 'night',
    label: 'Twilight Crossing',
    region: 'Monsoon Mist Valley',
    src: CINEMATIC_RAIL_SCENES.night,
    alt: 'Photorealistic Indian express train approaching across a stone mountain viaduct at blue-hour twilight with twin headlights cutting through waterfall mist',
    desktopPos: '65% 50%',
    mobilePos: '74% 48%',
    origin: '74% 52%',
    startScale: 1.01,
    endScale: 1.22,
    startX: 0.4,
    startY: 0.2,
    endX: -1.4,
    endY: -0.6,
    durationMs: 7800,
    headlights: [
      {
        left: '72.8%',
        top: '34.5%',
        size: '16rem',
        color: 'rgba(235, 246, 255, 0.92)',
        opacity: 0.8,
        beam: { angleDeg: 158, length: '30rem', spread: '9rem' },
      },
      {
        left: '72.2%',
        top: '50.2%',
        size: '14rem',
        color: 'rgba(255, 248, 222, 0.94)',
        opacity: 0.78,
        beam: { angleDeg: 154, length: '32rem', spread: '8rem' },
      },
    ],
    mistZone: { left: '14%', top: '38%', width: '36%', height: '48%' },
    hasSunbeam: false,
  },
];

const CROSSFADE_MS = 1400;

export const CinematicTrain3D: React.FC<CinematicTrain3DProps> = ({
  mood = 'golden',
  className = '',
}) => {
  const orderedShots = useMemo<CinematicShot[]>(() => {
    if (mood === 'night') {
      return [ALL_SHOTS[3], ALL_SHOTS[1], ALL_SHOTS[0], ALL_SHOTS[2]];
    }
    return ALL_SHOTS;
  }, [mood]);

  const [prefersReduced, setPrefersReduced] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [matchesNativeAspect, setMatchesNativeAspect] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0); // 0 -> 1 across active shot
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const targetParallax = useRef({ x: 0, y: 0 });
  const currentParallax = useRef({ x: 0, y: 0 });
  const shotStartRef = useRef<number>(Date.now());
  const pausedElapsedRef = useRef<number>(0);

  // Detect reduced motion, mobile viewport, and container aspect match for pixel-accurate lens flares
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobileMq = window.matchMedia('(max-width: 767px)');

    const syncMotion = () => {
      setPrefersReduced(motionMq.matches);
      if (motionMq.matches) setPaused(true);
    };
    const syncMobile = () => setIsMobile(mobileMq.matches);

    syncMotion();
    syncMobile();
    motionMq.addEventListener?.('change', syncMotion);
    mobileMq.addEventListener?.('change', syncMobile);

    let ro: ResizeObserver | null = null;
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      const checkAspect = (w: number, h: number) => {
        if (h <= 0) return;
        const ratio = w / h;
        setMatchesNativeAspect(ratio >= 1.52 && ratio <= 2.08);
      };
      const rect = containerRef.current.getBoundingClientRect();
      checkAspect(rect.width, rect.height);
      ro = new ResizeObserver((entries) => {
        const cr = entries[0]?.contentRect;
        if (cr) checkAspect(cr.width, cr.height);
      });
      ro.observe(containerRef.current);
    }

    return () => {
      motionMq.removeEventListener?.('change', syncMotion);
      mobileMq.removeEventListener?.('change', syncMobile);
      ro?.disconnect();
    };
  }, []);

  // Preload all 4 high-resolution scenes immediately so transitions never flash
  useEffect(() => {
    if (typeof window === 'undefined') return;
    ALL_SHOTS.forEach((shot) => {
      const preload = new Image();
      preload.src = shot.src;
    });
  }, []);

  // Reset shot index smoothly when switching light/dark theme mood
  useEffect(() => {
    setActiveIndex(0);
    setProgress(0);
    shotStartRef.current = Date.now();
    pausedElapsedRef.current = 0;
  }, [mood]);

  // Continuous cinema-lens progress clock for perspective approach + smooth auto-advance
  useEffect(() => {
    if (paused || prefersReduced) {
      pausedElapsedRef.current = progress * (orderedShots[activeIndex]?.durationMs ?? 7600);
      return;
    }

    const duration = orderedShots[activeIndex]?.durationMs ?? 7600;
    shotStartRef.current = Date.now() - pausedElapsedRef.current;

    let rafId = 0;
    const tick = () => {
      const elapsed = Date.now() - shotStartRef.current;
      const ratio = Math.min(1, elapsed / duration);
      setProgress(ratio);

      if (ratio >= 1) {
        pausedElapsedRef.current = 0;
        shotStartRef.current = Date.now();
        setActiveIndex((prev) => (prev + 1) % orderedShots.length);
        setProgress(0);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, paused, prefersReduced, orderedShots]);

  // Subtle pointer-driven camera parallax (desktop fine pointers only)
  useEffect(() => {
    if (prefersReduced || isMobile || typeof window === 'undefined') return;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      targetParallax.current = { x: nx, y: ny };
    };
    const handleLeave = () => {
      targetParallax.current = { x: 0, y: 0 };
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);

    let rafId = 0;
    const smooth = () => {
      currentParallax.current.x += (targetParallax.current.x - currentParallax.current.x) * 0.045;
      currentParallax.current.y += (targetParallax.current.y - currentParallax.current.y) * 0.045;
      setParallax({
        x: currentParallax.current.x,
        y: currentParallax.current.y,
      });
      rafId = window.requestAnimationFrame(smooth);
    };
    rafId = window.requestAnimationFrame(smooth);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, [prefersReduced, isMobile]);

  const selectShot = (idx: number) => {
    pausedElapsedRef.current = 0;
    shotStartRef.current = Date.now();
    setActiveIndex(idx);
    setProgress(0);
  };

  const activeShot = orderedShots[activeIndex] ?? orderedShots[0];

  // Smooth ease-in-out curve for realistic camera acceleration
  const easedProgress =
    prefersReduced ? 0.25 : 0.5 - Math.cos(progress * Math.PI) / 2;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-[#07162A] select-none ${className}`}
      aria-label="Cinematic Indian mountain railway scene"
    >
      {/* PHOTOREALISTIC MULTI-STAGE APPROACH LAYERS */}
      {orderedShots.map((shot, idx) => {
        const isActive = idx === activeIndex;
        const shotProgress = isActive ? easedProgress : idx < activeIndex ? 1 : 0;

        // Exponential-feeling dolly zoom locked onto each frame's real locomotive vanishing point
        const scale = prefersReduced
          ? 1.03
          : shot.startScale + (shot.endScale - shot.startScale) * shotProgress;
        const tx = prefersReduced
          ? 0
          : shot.startX + (shot.endX - shot.startX) * shotProgress - parallax.x * 1.4;
        const ty = prefersReduced
          ? 0
          : shot.startY + (shot.endY - shot.startY) * shotProgress - parallax.y * 0.9;

        const failed = Boolean(imgErrors[shot.id]);
        const headlightBoost = isActive ? 0.65 + shotProgress * 0.45 : 0.35;

        return (
          <div
            key={shot.id}
            className="absolute inset-0 will-change-[opacity]"
            style={{
              opacity: isActive ? 1 : 0,
              transition: `opacity ${CROSSFADE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
              zIndex: isActive ? 2 : 1,
            }}
            aria-hidden={!isActive}
          >
            {/* Camera Perspective Layer */}
            <div
              className="absolute inset-0 will-change-transform"
              style={{
                transform: `translate3d(${tx.toFixed(3)}%, ${ty.toFixed(3)}%, 0) scale(${scale.toFixed(4)})`,
                transformOrigin: isMobile ? shot.mobilePos : shot.origin,
              }}
            >
              {failed ? (
                <div className="w-full h-full bg-gradient-to-br from-[#071A33] via-[#0F2F4F] to-[#1D4ED8]/40 flex items-center justify-center">
                  <span className="text-white/70 text-sm font-medium tracking-wide">
                    RailReserve Scenic Network
                  </span>
                </div>
              ) : (
                <img
                  src={shot.src}
                  alt={shot.alt}
                  referrerPolicy="no-referrer"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  onError={() =>
                    setImgErrors((prev) => ({ ...prev, [shot.id]: true }))
                  }
                  className="w-full h-full object-cover"
                  style={{
                    objectPosition: isMobile ? shot.mobilePos : shot.desktopPos,
                    filter:
                      mood === 'night' && shot.nightFilter
                        ? shot.nightFilter
                        : 'contrast(1.03) saturate(1.05)',
                  }}
                />
              )}

              {/* Subtle Optical Headlight Flares & Volumetric Mist Beams Aligned to Each Locomotive */}
              {!prefersReduced && !failed && matchesNativeAspect && shot.headlights.map((light, li) => (
                <React.Fragment key={li}>
                  <div
                    className="pointer-events-none absolute rounded-full rr-headlight-flare"
                    style={{
                      left: light.left,
                      top: light.top,
                      width: light.size,
                      height: light.size,
                      background: `radial-gradient(circle, ${light.color} 0%, rgba(255,244,214,0.34) 24%, rgba(255,244,214,0.08) 54%, transparent 72%)`,
                      mixBlendMode: 'screen',
                      opacity: Math.min(1, light.opacity * headlightBoost),
                    }}
                  />
                  {light.beam && (
                    <div
                      className="pointer-events-none absolute"
                      style={{
                        left: light.left,
                        top: light.top,
                        width: light.beam.length,
                        height: light.beam.spread,
                        transformOrigin: '0% 50%',
                        transform: `translate(0, -50%) rotate(${light.beam.angleDeg}deg)`,
                        background:
                          'linear-gradient(90deg, rgba(255,248,225,0.28) 0%, rgba(238,246,255,0.10) 46%, transparent 100%)',
                        clipPath: 'polygon(0% 42%, 100% 0%, 100% 100%, 0% 58%)',
                        mixBlendMode: 'screen',
                        opacity: Math.min(0.88, headlightBoost * 0.68),
                      }}
                    />
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Drifting Mountain Mist Layer Over Waterfalls & Valley Gorge */}
            {!prefersReduced && (
              <div
                className="pointer-events-none absolute rr-mist-layer-a rounded-full blur-3xl"
                style={{
                  left: shot.mistZone.left,
                  top: shot.mistZone.top,
                  width: shot.mistZone.width,
                  height: shot.mistZone.height,
                  background:
                    mood === 'night'
                      ? 'radial-gradient(ellipse at center, rgba(165, 200, 240, 0.24) 0%, rgba(120, 165, 220, 0.08) 55%, transparent 78%)'
                      : 'radial-gradient(ellipse at center, rgba(255, 249, 232, 0.34) 0%, rgba(226, 238, 248, 0.14) 55%, transparent 80%)',
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* Golden-Hour Diagonal Sunlight Shafts */}
            {!prefersReduced && shot.hasSunbeam && mood !== 'night' && (
              <div
                className="pointer-events-none absolute inset-y-0 left-[22%] w-[38%] rr-sunbeam"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(255, 228, 168, 0.22) 38%, rgba(255, 244, 214, 0.08) 64%, transparent 100%)',
                  mixBlendMode: 'screen',
                }}
              />
            )}
          </div>
        );
      })}

      {/* Secondary Ambient Valley Fog Drift Across Lower Horizons */}
      {!prefersReduced && (
        <div
          className="pointer-events-none absolute inset-x-[-10%] bottom-[18%] h-[36%] z-[3] rr-mist-layer-b blur-2xl"
          style={{
            background:
              mood === 'night'
                ? 'radial-gradient(ellipse at 30% 60%, rgba(130, 175, 230, 0.14) 0%, transparent 65%)'
                : 'radial-gradient(ellipse at 28% 58%, rgba(255, 245, 222, 0.18) 0%, transparent 62%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Subtle Cinema Vignette for Natural Depth of Field */}
      <div
        className="pointer-events-none absolute inset-0 z-[4]"
        style={{
          background:
            'radial-gradient(ellipse 92% 84% at 62% 48%, transparent 50%, rgba(5, 16, 32, 0.36) 100%)',
        }}
      />

      {/* Discreet Editorial Scene Switcher (Top-Right, Well Away from Headline & Booking Forms) */}
      <div className="hidden sm:flex items-center gap-3 absolute top-5 right-6 lg:right-8 z-[12] px-3 py-1.5 rounded-full bg-[#06152B]/48 backdrop-blur-md border border-white/15 text-white/90">
        <span className="text-[11px] font-medium tracking-wide whitespace-nowrap">
          <span className="font-mono text-[#FDBA74] tabular-nums">
            0{activeIndex + 1}
          </span>
          <span className="text-white/40 mx-1.5">/</span>
          <span>{activeShot.region}</span>
        </span>
        <div className="flex items-center gap-1" role="tablist" aria-label="Select railway scene">
          {orderedShots.map((s, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`View ${s.label} scene`}
                onClick={() => selectShot(idx)}
                className="group relative h-4 flex items-center cursor-pointer focus-visible:outline-none"
              >
                <span
                  className={`block h-[3px] rounded-full transition-all duration-300 ${
                    selected
                      ? 'w-7 bg-white/35 overflow-hidden'
                      : 'w-2.5 bg-white/40 group-hover:bg-white/75'
                  }`}
                >
                  {selected && (
                    <span
                      className="block h-full bg-[#F97316] rounded-full origin-left"
                      style={{
                        transform: `scaleX(${prefersReduced ? 1 : Math.max(0.08, progress)})`,
                      }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            if (paused) {
              shotStartRef.current = Date.now() - pausedElapsedRef.current;
            }
            setPaused((p) => !p);
          }}
          aria-label={paused ? 'Play railway scene animation' : 'Pause railway scene animation'}
          className="ml-0.5 p-1 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          {paused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
};
