import React from 'react';

/**
 * Pure SVG + CSS GPU-composited moving express train layered smoothly inside the hero background.
 * Uses pointer-events-none so it never interferes with the booking search bar.
 */
export const HeroTrainScene: React.FC = () => {
  return (
    <div className="pointer-events-none select-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Parallax clouds layer */}
      <div className="absolute top-6 sm:top-10 left-0 right-0 h-24 overflow-hidden opacity-25">
        <div className="rr-clouds-track flex w-[200%]">
          {[0, 1].map((dup) => (
            <svg
              key={dup}
              viewBox="0 0 1200 100"
              preserveAspectRatio="none"
              className="w-1/2 h-24 shrink-0 text-white"
              fill="currentColor"
            >
              <path d="M110 55c0-14 14-24 30-22 8-13 30-16 42-6 14-4 28 5 28 19v9H110z" />
              <path d="M460 40c0-12 12-20 26-18 6-12 24-15 36-5 12-3 24 4 24 16v7H460z" />
              <path d="M840 62c0-13 13-22 28-20 7-12 28-14 39-5 13-3 26 5 26 17v8H840z" />
            </svg>
          ))}
        </div>
      </div>

      {/* Overhead catenary power poles & wires */}
      <div className="absolute bottom-[58px] left-0 right-0 h-28 overflow-hidden opacity-45">
        <div className="rr-trees-track flex w-[200%]">
          {[0, 1].map((dup) => (
            <svg
              key={dup}
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
              className="w-1/2 h-28 shrink-0"
              fill="none"
            >
              {/* Distant trees & station canopy silhouettes */}
              <g fill="#0A1D36" opacity="0.72">
                <circle cx="95" cy="96" r="18" />
                <circle cx="120" cy="92" r="22" />
                <circle cx="148" cy="98" r="16" />
                <circle cx="420" cy="94" r="20" />
                <circle cx="445" cy="99" r="14" />
                <circle cx="760" cy="95" r="21" />
                <circle cx="790" cy="99" r="16" />
                <circle cx="1060" cy="93" r="19" />
                <circle cx="1088" cy="98" r="15" />
                {/* Distant station canopy */}
                <path d="M565 118V82h110v36h-10v-26H575v26z" />
                <path d="M555 82l65-14 65 14z" />
              </g>

              {/* Catenary poles */}
              <g stroke="#93C5FD" strokeOpacity="0.45" strokeWidth="2">
                <line x1="220" y1="22" x2="220" y2="120" />
                <line x1="205" y1="30" x2="236" y2="30" />
                <line x1="620" y1="22" x2="620" y2="120" />
                <line x1="605" y1="30" x2="636" y2="30" />
                <line x1="1020" y1="22" x2="1020" y2="120" />
                <line x1="1005" y1="30" x2="1036" y2="30" />
                {/* Wire spans */}
                <path d="M0 30 Q110 42 220 30 Q420 44 620 30 Q820 44 1020 30 Q1110 38 1200 30" strokeWidth="1" />
                <line x1="0" y1="42" x2="1200" y2="42" strokeWidth="1" strokeOpacity="0.3" />
              </g>

              {/* Railway signal post */}
              <g transform="translate(895, 42)">
                <rect x="4" y="18" width="4" height="60" fill="#64748B" />
                <rect x="0" y="0" width="12" height="28" rx="4" fill="#0F172A" stroke="#475569" strokeWidth="1" />
                <circle cx="6" cy="8" r="3" fill="#22C55E" className="rr-signal-green" />
                <circle cx="6" cy="19" r="3" fill="#F59E0B" className="rr-signal-amber" />
              </g>
            </svg>
          ))}
        </div>
      </div>

      {/* Moving High-Speed Express Train */}
      <div className="absolute bottom-[56px] left-0 w-full overflow-hidden">
        <div className="rr-train-runner inline-flex items-end drop-shadow-[0_10px_22px_rgba(6,19,37,0.65)]">
          <svg
            width="620"
            height="68"
            viewBox="0 0 620 68"
            fill="none"
            className="w-[410px] sm:w-[540px] lg:w-[640px] h-auto"
          >
            {/* Coach 3 (Rear) */}
            <g transform="translate(0, 14)">
              <rect x="2" y="8" width="138" height="34" rx="5" fill="#122E54" stroke="#3B82F6" strokeOpacity="0.35" strokeWidth="1" />
              <rect x="2" y="29" width="138" height="5" fill="#EA580C" />
              {[12, 30, 48, 66, 84, 102, 120].map((wx) => (
                <rect key={wx} x={wx} y="15" width="12" height="10" rx="2" fill="#FDE68A" opacity="0.88" />
              ))}
              <rect x="2" y="38" width="138" height="4" fill="#061325" />
              <Wheel cx={26} cy={46} />
              <Wheel cx={44} cy={46} />
              <Wheel cx={98} cy={46} />
              <Wheel cx={116} cy={46} />
            </g>

            {/* Coupler */}
            <rect x="140" y="42" width="10" height="5" fill="#0F172A" />

            {/* Coach 2 (Middle) */}
            <g transform="translate(148, 14)">
              <rect x="0" y="8" width="138" height="34" rx="4" fill="#1E3A8A" stroke="#60A5FA" strokeOpacity="0.4" strokeWidth="1" />
              <rect x="0" y="29" width="138" height="5" fill="#EA580C" />
              {[10, 28, 46, 64, 82, 100, 118].map((wx) => (
                <rect key={wx} x={wx} y="15" width="12" height="10" rx="2" fill="#FEF3C7" opacity="0.92" />
              ))}
              <rect x="0" y="38" width="138" height="4" fill="#061325" />
              <Wheel cx={24} cy={46} />
              <Wheel cx={42} cy={46} />
              <Wheel cx={96} cy={46} />
              <Wheel cx={114} cy={46} />
            </g>

            {/* Coupler */}
            <rect x="286" y="42" width="10" height="5" fill="#0F172A" />

            {/* Coach 1 (Executive) */}
            <g transform="translate(294, 14)">
              <rect x="0" y="8" width="138" height="34" rx="4" fill="#122E54" stroke="#60A5FA" strokeOpacity="0.4" strokeWidth="1" />
              <rect x="0" y="29" width="138" height="5" fill="#EA580C" />
              {[10, 28, 46, 64, 82, 100, 118].map((wx) => (
                <rect key={wx} x={wx} y="15" width="12" height="10" rx="2" fill="#FDBA74" opacity="0.9" />
              ))}
              <rect x="0" y="38" width="138" height="4" fill="#061325" />
              <Wheel cx={24} cy={46} />
              <Wheel cx={42} cy={46} />
              <Wheel cx={96} cy={46} />
              <Wheel cx={114} cy={46} />
            </g>

            {/* Coupler */}
            <rect x="432" y="42" width="10" height="5" fill="#0F172A" />

            {/* Aerodynamic Locomotive */}
            <g transform="translate(440, 2)">
              {/* Pantograph */}
              <path d="M40 20 L55 8 L70 20 M46 8 L64 8" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
              {/* Sleek nose body */}
              <path
                d="M0 20 H102 C122 20 144 33 162 49 C166 52 164 56 158 56 H0 Z"
                fill="#0B1F3A"
                stroke="#60A5FA"
                strokeOpacity="0.5"
                strokeWidth="1.2"
              />
              {/* Royal blue roof stripe */}
              <path d="M0 20 H100 C118 20 132 27 142 35 H0 Z" fill="#1D4ED8" />
              {/* Express orange aerodynamic stripe */}
              <path d="M0 41 H150 L158 46 H0 Z" fill="#EA580C" />
              {/* Driver cab glass */}
              <path d="M98 25 H118 C126 27 134 32 139 38 H98 Z" fill="#BAE6FD" opacity="0.92" />
              {/* Side windows */}
              {[12, 34, 56, 76].map((wx) => (
                <rect key={wx} x={wx} y="27" width="14" height="10" rx="2" fill="#FDE68A" opacity="0.9" />
              ))}
              {/* Headlight beam */}
              <polygon points="160,48 220,30 220,66 160,55" fill="url(#rr-beam-grad)" />
              <circle cx="159" cy="51" r="2.6" fill="#FEF08A" />
              <Wheel cx={26} cy={58} />
              <Wheel cx={46} cy={58} />
              <Wheel cx={104} cy={58} />
              <Wheel cx={124} cy={58} />
            </g>

            <defs>
              <linearGradient id="rr-beam-grad" x1="160" y1="51" x2="220" y2="51" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* Railway Track & Animated Sleepers Base */}
      <div className="absolute bottom-0 left-0 right-0 h-[58px] bg-gradient-to-b from-[#08172C]/90 to-[#040D1B]">
        {/* Steel rails */}
        <div className="absolute top-[2px] left-0 right-0 h-[3px] bg-slate-300/80" />
        <div className="absolute top-[7px] left-0 right-0 h-[2px] bg-slate-500/60" />
        {/* Scrolling sleepers / ties */}
        <div className="absolute top-[10px] left-0 right-0 h-3 overflow-hidden">
          <div
            className="rr-ties-track w-[200%] h-full opacity-70"
            style={{
              backgroundImage: 'repeating-linear-gradient(90deg, #334155 0 10px, transparent 10px 30px)',
            }}
          />
        </div>
      </div>
    </div>
  );
};

const Wheel: React.FC<{ cx: number; cy: number }> = ({ cx, cy }) => (
  <g className="rr-wheel">
    <circle cx={cx} cy={cy} r="6.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.5" />
    <line x1={cx - 4.5} y1={cy} x2={cx + 4.5} y2={cy} stroke="#CBD5E1" strokeWidth="1.1" />
    <line x1={cx} y1={cy - 4.5} x2={cx} y2={cy + 4.5} stroke="#CBD5E1" strokeWidth="1.1" />
    <circle cx={cx} cy={cy} r="1.6" fill="#EA580C" />
  </g>
);
