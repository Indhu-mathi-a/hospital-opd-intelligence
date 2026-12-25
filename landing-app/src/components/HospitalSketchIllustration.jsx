import { useId } from 'react';
import sketchImg from '../assets/city-care-hospital-sketch.jpg';

export function HospitalSketchIllustration({ className = '' }) {
  const maskId = `city-care-ink-${useId().replace(/:/g, '')}`;

  return (
    <div
      className={`relative select-none bg-white ${className}`}
      aria-label="Architectural royal-blue pen-and-ink illustration of City Care Hospital"
    >
      <svg
        viewBox="0 0 1344 756"
        className="block w-full h-auto"
        role="img"
        aria-label="City Care Hospital architectural sketch"
      >
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse">
            <rect x="0" y="0" width="1344" height="756" fill="black" />
            {/* Stage 1: Roof cornice, City Care Hospital parapet, and upper floors */}
            <path
              d="M 140 278 L 474 100 L 1018 256 M 472 135 L 1016 278 M 462 195 L 1018 320 M 462 265 L 1018 370"
              fill="none"
              stroke="white"
              strokeWidth="92"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="sketch-mask-1"
            />
            {/* Stage 2: Main window bays & left perspective wing */}
            <path
              d="M 1018 422 L 462 342 L 135 415 M 135 328 L 474 195 M 462 415 L 1018 475 M 135 500 L 474 435"
              fill="none"
              stroke="white"
              strokeWidth="98"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="sketch-mask-2"
            />
            {/* Stage 3: Ground lobby, entrance canopy & right 2-story annex */}
            <path
              d="M 410 545 L 920 532 L 1280 515 M 860 465 L 1275 480 M 860 582 L 1275 588 M 360 600 L 890 595"
              fill="none"
              stroke="white"
              strokeWidth="108"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="sketch-mask-3"
            />
            {/* Stage 4: Flanking palms, driveway curbs, bollards & landscaping */}
            <path
              d="M 10 420 Q 105 510 190 645 M 18 658 Q 672 628 1325 658 M 1150 420 Q 1245 520 1325 645 M 120 718 Q 672 690 1325 720"
              fill="none"
              stroke="white"
              strokeWidth="140"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="sketch-mask-4"
            />
            {/* Final crisp settle ensuring 100% ink visibility */}
            <rect
              x="0"
              y="0"
              width="1344"
              height="756"
              fill="white"
              className="sketch-mask-fill"
            />
          </mask>
        </defs>

        {/* Initial pen-skeleton wireframe lines drawn first, fading seamlessly into full ink */}
        <g
          fill="none"
          stroke="#1c3ea2"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="sketch-wireframe-group"
        >
          <path
            d="M 148 280 L 474 101 L 1012 255 L 1012 503 M 474 101 L 474 610 M 474 153 L 1012 291"
            pathLength="1"
            className="sketch-wire-1"
          />
          <path
            d="M 474 228 L 1012 343 M 474 303 L 1012 396 M 474 378 L 1012 450 M 474 453 L 1012 503 M 148 336 L 474 228 M 148 456 L 474 378"
            pathLength="1"
            className="sketch-wire-2"
          />
          <path
            d="M 562 182 L 562 515 M 650 202 L 650 510 M 740 225 L 740 503 M 832 248 L 832 510 M 924 270 L 924 510"
            pathLength="1"
            className="sketch-wire-3"
          />
          <path
            d="M 575 516 L 758 500 L 908 518 M 875 462 L 1122 440 L 1256 468 M 35 650 L 1310 650"
            pathLength="1"
            className="sketch-wire-4"
          />
        </g>

        {/* Full high-detail royal-blue architectural pen-and-ink artwork revealed progressively */}
        <image
          href={sketchImg}
          x="0"
          y="0"
          width="1344"
          height="756"
          preserveAspectRatio="xMidYMid meet"
          mask={`url(#${maskId})`}
        />
      </svg>
    </div>
  );
}
