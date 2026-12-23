import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TrainImage } from './TrainImage';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface SceneSpec {
  id: string;
  kicker: string;
  title: string;
  description: string;
  imageKey: 'coastal' | 'hero' | 'terminal' | 'sleeper';
  ctaLabel: string;
  ctaTo: string;
  overlayClass: string;
  accentText: string;
}

const SCENES: SceneSpec[] = [
  {
    id: 'green-landscape',
    kicker: 'Scene 1 · Green Landscape',
    title: 'Through misty valleys and mountain corridors',
    description:
      'Glide across lush emerald plains and western ghat foothills with panoramic coach windows and quiet electric traction.',
    imageKey: 'coastal',
    ctaLabel: 'Explore Scenic Routes',
    ctaTo: '/search',
    overlayClass: 'from-[#061325]/92 via-[#0B1F3A]/52 to-transparent',
    accentText: 'text-emerald-300',
  },
  {
    id: 'railway-bridge',
    kicker: 'Scene 2 · Railway Bridge',
    title: 'Engineering precision across towering viaducts',
    description:
      'High-speed express corridors span rivers and gorges on steel and concrete viaducts with real-time simulated journey telemetry.',
    imageKey: 'hero',
    ctaLabel: 'Open Live Train Status',
    ctaTo: '/tracker',
    overlayClass: 'from-[#061325]/92 via-[#0B1F3A]/48 to-transparent',
    accentText: 'text-amber-300',
  },
  {
    id: 'modern-station',
    kicker: 'Scene 3 · Modern Railway Station',
    title: 'Seamless platform arrivals and seat-side dining',
    description:
      'Modernized Indian terminals connect platform food delivery, digital unreserved boarding, and clear coach position indicators.',
    imageKey: 'terminal',
    ctaLabel: 'Order Food to Your Seat',
    ctaTo: '/food-delivery',
    overlayClass: 'from-[#061325]/92 via-[#0B1F3A]/50 to-transparent',
    accentText: 'text-sky-300',
  },
  {
    id: 'night-journey',
    kicker: 'Scene 4 · Night Railway Journey',
    title: 'Warm glowing cabins and smart destination alarms',
    description:
      'Rest easy through overnight runs while illuminated sleeper bays cruise under dark blue skies and automatic alerts wake you 10 minutes before arrival.',
    imageKey: 'sleeper',
    ctaLabel: 'Set Destination Alarm',
    ctaTo: '/alarms',
    overlayClass: 'from-[#040B1A]/95 via-[#0B1F3A]/60 to-[#0B1F3A]/20',
    accentText: 'text-[#FDBA74]',
  },
];

export const CinematicScenes: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !containerRef.current) return;

    const ctx = gsap.context(() => {
      const panels = gsap.utils.toArray<HTMLElement>('.rr-scene-card');
      panels.forEach((panel) => {
        const img = panel.querySelector('.rr-scene-img');
        const text = panel.querySelector('.rr-scene-copy');

        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.08, yPercent: -4 },
            {
              scale: 1.0,
              yPercent: 4,
              ease: 'none',
              scrollTrigger: {
                trigger: panel,
                start: 'top bottom',
                end: 'bottom top',
                scrub: true,
              },
            }
          );
        }

        if (text) {
          gsap.fromTo(
            text,
            { opacity: 0, y: 26 },
            {
              opacity: 1,
              y: 0,
              duration: 0.65,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: panel,
                start: 'top 80%',
                toggleActions: 'play none none reverse',
              },
            }
          );
        }
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <section ref={containerRef} className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-semibold text-[#EA580C] tracking-wide mb-1.5">
          Cinematic Railway Journeys
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1F3A] dark:text-white">
          Four environments. One unified rail platform.
        </h2>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          From sunrise green corridors to illuminated overnight sleepers, every stage of travel is crafted with depth and calm clarity.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {SCENES.map((scene) => (
          <article
            key={scene.id}
            className="rr-scene-card group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 aspect-[16/10] bg-[#0B1F3A]"
          >
            <div className="rr-scene-img absolute inset-0 will-change-transform">
              <TrainImage
                imageKey={scene.imageKey}
                alt={scene.title}
                className="w-full h-full object-cover object-center"
              />
            </div>

            {/* Subtle measured gradient scrim for guaranteed AA contrast */}
            <div className={`absolute inset-0 bg-gradient-to-t ${scene.overlayClass}`} />

            {/* Moving mini light-streak rail indicator on night & bridge cards */}
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10 overflow-hidden">
              <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-[#F59E0B] to-transparent rr-loader-bar" />
            </div>

            <div className="rr-scene-copy relative z-10 h-full flex flex-col justify-end p-6 sm:p-7">
              <p className={`text-xs font-semibold tracking-wide ${scene.accentText}`}>{scene.kicker}</p>
              <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                {scene.title}
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-200/95 max-w-md leading-relaxed">
                {scene.description}
              </p>
              <Link
                to={scene.ctaTo}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#FDBA74] transition-colors w-fit"
              >
                {scene.ctaLabel}
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
