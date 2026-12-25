import buildingCoreImg from '../assets/city-care-building-core.jpg';
import sketchImg from '../assets/city-care-hospital-sketch.jpg';

export function HospitalSketchIllustration({ className = '' }) {
  return (
    <div
      className={`relative aspect-[16/9] w-full overflow-hidden select-none bg-white ${className}`}
      aria-label="Architectural royal-blue pen-and-ink illustration of City Care Hospital"
    >
      {/* Layer 1 (0.0s–1.5s): Crisp royal-blue architectural wireframe sketching onto white paper */}
      <svg
        viewBox="0 0 1344 756"
        className="absolute inset-0 h-full w-full sketch-wireframe-group"
        fill="none"
        stroke="#1c3ea2"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Main building perimeter, roof cornice & parapet */}
        <path
          d="M 148 280 L 474 101 L 1012 255 L 1012 503 M 474 101 L 474 610 M 474 153 L 1012 291 M 148 280 L 148 585"
          pathLength="1"
          className="sketch-wire-1"
        />
        {/* Horizontal floor slabs & left wing perspective lines */}
        <path
          d="M 474 162 L 1012 298 M 474 228 L 1012 343 M 474 303 L 1012 396 M 474 378 L 1012 450 M 474 453 L 1012 503 M 148 336 L 474 228 M 148 396 L 474 303 M 148 456 L 474 378 M 148 516 L 474 453"
          pathLength="1"
          className="sketch-wire-2"
        />
        {/* Vertical window mullions, entrance canopy & right annex */}
        <path
          d="M 562 182 L 562 515 M 650 202 L 650 510 M 740 225 L 740 503 M 832 248 L 832 510 M 924 270 L 924 510 M 575 516 L 758 500 L 908 518 M 875 462 L 1122 440 L 1256 468 L 1256 588"
          pathLength="1"
          className="sketch-wire-3"
        />
        {/* Foreground palms, curved driveway & bollards */}
        <path
          d="M 72 628 Q 76 520 74 455 M 74 455 Q 35 435 16 458 M 74 455 Q 112 435 130 462 M 1198 612 Q 1200 520 1198 465 M 1198 465 Q 1160 448 1142 470 M 1198 465 Q 1236 448 1252 472 M 35 650 Q 320 632 455 680 M 625 650 Q 870 632 1085 655 M 408 642 L 408 672 M 778 632 L 778 656"
          pathLength="1"
          className="sketch-wire-4"
        />
      </svg>

      {/* Layer 2 (0.7s–1.65s): Main hospital block, cross-hatching & CITY CARE HOSPITAL signage */}
      <img
        src={buildingCoreImg}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-contain mix-blend-multiply sketch-layer-core"
      />

      {/* Layer 3 (1.4s–2.45s): Complete royal-blue architectural sketch with palms & driveway */}
      <img
        src={sketchImg}
        alt="City Care Hospital architectural sketch"
        loading="eager"
        decoding="async"
        className="relative block h-full w-full object-contain sketch-layer-full"
      />
    </div>
  );
}
