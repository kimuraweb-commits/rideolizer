import React from 'react';

const PALETTES = [
  { sky: '#b9e4f4', hill: '#7dbe6a', hill2: '#5aa34d', road: '#5b5f66', house: '#f4efe4' },
  { sky: '#9fd8ef', hill: '#3ec6b0', hill2: '#2aa392', road: '#4d5560', house: '#fff7ea' },
  { sky: '#d7e8ff', hill: '#c9b4f0', hill2: '#9d86d4', road: '#4a4f59', house: '#fffdf8' },
  { sky: '#ffe7c2', hill: '#f0b45a', hill2: '#d9923d', road: '#555b64', house: '#fff8ee' },
];

export const RouteArt: React.FC<{
  variant?: number;
  riders?: Array<{ id: string; name: string; progress: number; color: string }>;
  className?: string;
  fill?: boolean;
}> = ({ variant = 0, riders = [], className, fill = false }) => {
  const p = PALETTES[variant % PALETTES.length];
  return (
    <svg viewBox="0 0 640 280" preserveAspectRatio={fill ? 'xMidYMid slice' : 'xMidYMid meet'} className={className || 'block h-auto w-full'} role="img" aria-hidden>
      <rect width="640" height="280" fill={p.sky} />
      <circle cx="520" cy="48" r="22" fill="#ffe08a" stroke="#161616" strokeWidth="3" />
      <ellipse cx="120" cy="52" rx="34" ry="14" fill="#fff" />
      <ellipse cx="148" cy="52" rx="22" ry="12" fill="#fff" />
      <ellipse cx="300" cy="40" rx="28" ry="12" fill="#fff" />
      <path d="M0 168 C90 110, 180 150, 260 128 C360 98, 430 150, 640 118 L640 280 L0 280 Z" fill={p.hill2} />
      <path d="M0 196 C120 150, 210 188, 310 164 C430 136, 520 178, 640 150 L640 280 L0 280 Z" fill={p.hill} />
      <path d="M40 250 C180 210, 250 232, 340 214 C450 192, 520 220, 640 196 L640 250 C500 268, 360 236, 250 258 C160 274, 80 262, 0 250 Z" fill={p.road} />
      <path d="M70 236 H150 M210 228 H300 M360 220 H450 M500 214 H580" stroke="#f6c945" strokeWidth="4" strokeDasharray="16 12" />
      <rect x="86" y="168" width="28" height="36" fill={p.house} stroke="#161616" strokeWidth="3" />
      <polygon points="82,168 100,150 118,168" fill="#f07167" stroke="#161616" strokeWidth="3" />
      <rect x="470" y="156" width="34" height="40" fill={p.house} stroke="#161616" strokeWidth="3" />
      <polygon points="466,156 487,136 508,156" fill="#4ec4e0" stroke="#161616" strokeWidth="3" />
      <rect x="168" y="150" width="8" height="46" fill="#3f6b34" />
      <circle cx="172" cy="146" r="16" fill="#2f8a45" stroke="#161616" strokeWidth="3" />
      <rect x="400" y="142" width="8" height="50" fill="#3f6b34" />
      <circle cx="404" cy="138" r="18" fill="#247a3c" stroke="#161616" strokeWidth="3" />
      {riders.map((rider, index) => {
        const x = 48 + Math.max(0, Math.min(1, rider.progress)) * 540;
        const y = 228 - index * 8;
        return (
          <g key={rider.id} transform={`translate(${x} ${y})`}>
            <circle cx="0" cy="-16" r="8" fill={rider.color} stroke="#161616" strokeWidth="3" />
            <path d="M-10 2 L0 -8 L12 2" fill="none" stroke="#161616" strokeWidth="3" />
            <circle cx="-8" cy="8" r="7" fill="#fff" stroke="#161616" strokeWidth="3" />
            <circle cx="10" cy="8" r="7" fill="#fff" stroke="#161616" strokeWidth="3" />
            <text x="0" y="-30" textAnchor="middle" fontSize="11" fontWeight="800" fill="#161616">{rider.name}</text>
          </g>
        );
      })}
    </svg>
  );
};

export function routeTone(index: number): string {
  return ['#d7eef6', '#3ec6b0', '#c9b4f0', '#f6c945'][index % 4];
}
