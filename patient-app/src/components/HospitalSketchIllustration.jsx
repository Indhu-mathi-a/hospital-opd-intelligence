export function HospitalSketchIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 640 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Motion architectural sketch of City Care Hospital Out Patient Centre"
      className={`animate-sketch-enter ${className}`}
    >
      {/* Drifting hand-drawn sky clouds & contour strokes */}
      <g className="animate-sky-drift" stroke="#1b3687" strokeLinecap="round">
        <path
          d="M125 46C175 28 242 29 296 19M355 32C418 22 480 38 548 48"
          strokeWidth="1"
          strokeOpacity="0.24"
        />
        <path
          d="M160 36C180 28 205 28 222 36M432 28C452 20 476 22 492 31"
          strokeWidth="0.9"
          strokeOpacity="0.2"
        />
      </g>

      {/* Far background right wing (pen draw stage 2) */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round" opacity="0.58">
        <polygon
          pathLength="1"
          points="515,134 612,150 612,214 515,214"
          fill="#ffffff"
          strokeWidth="1.2"
          className="sketch-draw-2"
        />
        <line pathLength="1" x1="515" y1="152" x2="612" y2="165" strokeWidth="0.9" className="sketch-draw-3" />
        <line pathLength="1" x1="515" y1="170" x2="612" y2="180" strokeWidth="0.9" className="sketch-draw-3" />
        <line pathLength="1" x1="515" y1="188" x2="612" y2="195" strokeWidth="0.9" className="sketch-draw-3" />
        <line pathLength="1" x1="542" y1="138" x2="542" y2="214" strokeWidth="0.8" strokeOpacity="0.65" className="sketch-draw-3" />
        <line pathLength="1" x1="568" y1="142" x2="568" y2="214" strokeWidth="0.8" strokeOpacity="0.65" className="sketch-draw-3" />
        <line pathLength="1" x1="592" y1="146" x2="592" y2="214" strokeWidth="0.8" strokeOpacity="0.65" className="sketch-draw-3" />
      </g>

      {/* Left architectural wing in perspective */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <polygon
          pathLength="1"
          points="24,84 102,42 102,216 24,216"
          fill="#f8fbff"
          strokeWidth="1.4"
          className="sketch-draw-2"
        />
        <line pathLength="1" x1="20" y1="86" x2="104" y2="41" strokeWidth="0.9" strokeOpacity="0.45" className="sketch-draw-2" />
        <line pathLength="1" x1="24" y1="106" x2="102" y2="70" strokeWidth="1" strokeOpacity="0.7" className="sketch-draw-3" />
        <line pathLength="1" x1="24" y1="128" x2="102" y2="96" strokeWidth="1" strokeOpacity="0.7" className="sketch-draw-3" />
        <line pathLength="1" x1="24" y1="150" x2="102" y2="122" strokeWidth="1" strokeOpacity="0.7" className="sketch-draw-3" />
        <line pathLength="1" x1="24" y1="172" x2="102" y2="148" strokeWidth="1" strokeOpacity="0.7" className="sketch-draw-3" />
        <line pathLength="1" x1="24" y1="194" x2="102" y2="174" strokeWidth="1" strokeOpacity="0.7" className="sketch-draw-3" />
        <line pathLength="1" x1="48" y1="71" x2="48" y2="216" strokeWidth="0.9" strokeOpacity="0.45" className="sketch-draw-3" />
        <line pathLength="1" x1="74" y1="57" x2="74" y2="216" strokeWidth="0.9" strokeOpacity="0.45" className="sketch-draw-3" />
      </g>

      {/* Main Out Patient Centre building elevation (self-drawing ink lines + overshoot edges) */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <polygon
          pathLength="1"
          points="102,38 518,92 518,218 102,218"
          fill="#ffffff"
          strokeWidth="1.8"
          className="sketch-draw-1"
        />
        {/* Parapet cornice band */}
        <polygon
          pathLength="1"
          points="102,38 518,92 518,108 102,58"
          fill="#f3f7fd"
          strokeWidth="1.3"
          className="sketch-draw-2"
        />
        {/* Hand-sketched roof overhang strokes */}
        <polyline
          pathLength="1"
          points="94,39 102,34 524,89"
          fill="none"
          strokeWidth="1.4"
          className="sketch-draw-1"
        />
        <line
          pathLength="1"
          x1="100"
          y1="32"
          x2="100"
          y2="220"
          strokeWidth="0.9"
          strokeOpacity="0.35"
          className="sketch-draw-2"
        />

        {/* Facade Lettering */}
        <text
          x="312"
          y="74"
          textAnchor="middle"
          fill="#1b3687"
          stroke="none"
          fontSize="10.2"
          fontWeight="800"
          letterSpacing="0.8"
          transform="rotate(7.2 312 74)"
          className="sketch-sign-reveal"
        >
          CITY CARE HOSPITAL &amp; OUT PATIENT CENTRE
        </text>

        {/* Horizontal floor slabs drawn sequentially */}
        <line pathLength="1" x1="102" y1="80" x2="518" y2="124" strokeWidth="1.2" className="sketch-draw-2" />
        <line pathLength="1" x1="102" y1="84" x2="518" y2="127" strokeWidth="0.8" strokeOpacity="0.45" className="sketch-draw-3" />

        <line pathLength="1" x1="102" y1="104" x2="518" y2="142" strokeWidth="1.2" className="sketch-draw-2" />
        <line pathLength="1" x1="102" y1="108" x2="518" y2="145" strokeWidth="0.8" strokeOpacity="0.45" className="sketch-draw-3" />

        <line pathLength="1" x1="102" y1="128" x2="518" y2="160" strokeWidth="1.2" className="sketch-draw-2" />
        <line pathLength="1" x1="102" y1="132" x2="518" y2="163" strokeWidth="0.8" strokeOpacity="0.45" className="sketch-draw-3" />

        <line pathLength="1" x1="102" y1="152" x2="518" y2="178" strokeWidth="1.2" className="sketch-draw-2" />
        <line pathLength="1" x1="102" y1="156" x2="518" y2="181" strokeWidth="0.8" strokeOpacity="0.45" className="sketch-draw-3" />

        <line pathLength="1" x1="102" y1="176" x2="518" y2="196" strokeWidth="1.3" className="sketch-draw-2" />
        <line pathLength="1" x1="102" y1="181" x2="518" y2="200" strokeWidth="0.8" strokeOpacity="0.45" className="sketch-draw-3" />

        {/* Architectural vertical columns */}
        {[136, 172, 208, 244, 280, 316, 352, 388, 424, 460, 492].map((x, idx) => {
          const topY = 58 + ((x - 102) / (518 - 102)) * (108 - 58);
          return (
            <line
              key={x}
              pathLength="1"
              x1={x}
              y1={topY}
              x2={x}
              y2="218"
              strokeWidth={idx % 2 === 0 ? '1.1' : '0.85'}
              strokeOpacity={idx % 2 === 0 ? '0.85' : '0.5'}
              className="sketch-draw-3"
            />
          );
        })}

        {/* Subtle animated glass reflections */}
        <g className="animate-window-shimmer" stroke="#1b3687" strokeWidth="0.8" strokeOpacity="0.35">
          <line x1="144" y1="74" x2="132" y2="96" />
          <line x1="152" y1="76" x2="140" y2="98" />
          <line x1="252" y1="92" x2="240" y2="114" />
          <line x1="260" y1="94" x2="248" y2="116" />
          <line x1="360" y1="110" x2="348" y2="132" />
          <line x1="432" y1="120" x2="420" y2="142" />
        </g>

        {/* Fine window mullion hatching */}
        {[114, 148, 184, 220, 256, 292, 328, 364, 400, 436, 472].map((x) => {
          const ratio = (x - 102) / (518 - 102);
          const yTop = 64 + ratio * 48;
          const yGround = 175 + ratio * 22;
          return (
            <g key={`m-${x}`} strokeWidth="0.65" strokeOpacity="0.3">
              <line pathLength="1" x1={x} y1={yTop} x2={x} y2={yGround} className="sketch-draw-4" />
              <line pathLength="1" x1={x + 10} y1={yTop + 2} x2={x + 10} y2={yGround} className="sketch-draw-4" />
            </g>
          );
        })}

        {/* Welcoming outpatient glass canopy & soft pulsing doorway */}
        <polygon
          pathLength="1"
          points="154,185 320,192 315,198 148,191"
          fill="#eef4fc"
          strokeWidth="1.2"
          className="sketch-draw-3"
        />
        <rect
          x="205"
          y="195"
          width="34"
          height="23"
          fill="#ccf2d6"
          className="animate-canopy-glow"
          stroke="#1b3687"
          strokeWidth="1"
        />
        <line pathLength="1" x1="184" y1="191" x2="184" y2="218" strokeWidth="1.1" className="sketch-draw-4" />
        <line pathLength="1" x1="252" y1="194" x2="252" y2="218" strokeWidth="1.1" className="sketch-draw-4" />
      </g>

      {/* Left softly swaying palm tree & foliage */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <g className="animate-tree-sway">
          <path pathLength="1" d="M84 218C84 198 86 184 90 172" strokeWidth="1.6" className="sketch-draw-3" />
          <path pathLength="1" d="M90 172C76 164 62 168 54 174" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M90 172C78 158 65 156 56 160" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M90 172C86 154 80 148 72 150" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M90 172C102 156 116 156 124 162" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M90 172C104 166 118 170 124 178" strokeWidth="1.2" className="sketch-draw-4" />
        </g>
        <path
          pathLength="1"
          d="M52 218C54 206 66 202 78 206C88 198 106 202 114 212C122 206 134 210 138 218Z"
          fill="#ffffff"
          strokeWidth="1.2"
          className="sketch-draw-4"
        />
      </g>

      {/* Right softly swaying tree & foliage */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <g className="animate-tree-sway">
          <path pathLength="1" d="M558 218C558 194 556 178 552 162" strokeWidth="1.5" className="sketch-draw-3" />
          <path pathLength="1" d="M552 162C536 154 522 158 514 166" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M552 162C540 146 528 144 518 148" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M552 162C564 146 578 146 588 154" strokeWidth="1.2" className="sketch-draw-4" />
          <path pathLength="1" d="M552 162C568 158 584 164 592 172" strokeWidth="1.2" className="sketch-draw-4" />
        </g>
        <path
          pathLength="1"
          d="M500 218C506 204 520 202 532 208C544 198 564 202 572 212C584 204 598 208 604 218Z"
          fill="#ffffff"
          strokeWidth="1.2"
          className="sketch-draw-4"
        />
      </g>

      {/* Foreground walkway & bollards */}
      <g stroke="#1b3687" strokeLinecap="round">
        <line pathLength="1" x1="8" y1="218" x2="632" y2="218" strokeWidth="1.4" className="sketch-draw-1" />
        <line pathLength="1" x1="16" y1="226" x2="624" y2="226" strokeWidth="0.9" strokeOpacity="0.45" className="sketch-draw-3" />
        {[148, 224, 304, 384, 464].map((bx) => (
          <line key={bx} pathLength="1" x1={bx} y1="212" x2={bx} y2="222" strokeWidth="2.1" className="sketch-draw-4" />
        ))}
      </g>
    </svg>
  );
}
