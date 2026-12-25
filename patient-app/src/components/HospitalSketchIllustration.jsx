export function HospitalSketchIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 640 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Architectural sketch of City Care Hospital Out Patient Centre"
      className={className}
    >
      {/* Subtle sky contour sketch strokes */}
      <path
        d="M155 46C205 30 265 32 325 22M375 34C425 28 480 42 535 50"
        stroke="#1b3687"
        strokeWidth="0.9"
        strokeOpacity="0.22"
        strokeLinecap="round"
      />

      {/* Far background right annex */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round" opacity="0.55">
        <polygon
          points="515,134 612,150 612,214 515,214"
          fill="#ffffff"
          strokeWidth="1.2"
        />
        <line x1="515" y1="152" x2="612" y2="165" strokeWidth="0.9" />
        <line x1="515" y1="170" x2="612" y2="180" strokeWidth="0.9" />
        <line x1="515" y1="188" x2="612" y2="195" strokeWidth="0.9" />
        <line x1="542" y1="138" x2="542" y2="214" strokeWidth="0.8" strokeOpacity="0.65" />
        <line x1="568" y1="142" x2="568" y2="214" strokeWidth="0.8" strokeOpacity="0.65" />
        <line x1="592" y1="146" x2="592" y2="214" strokeWidth="0.8" strokeOpacity="0.65" />
      </g>

      {/* Left architectural wing in perspective */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <polygon
          points="24,84 102,42 102,216 24,216"
          fill="#f8fbff"
          strokeWidth="1.4"
        />
        <line x1="24" y1="106" x2="102" y2="70" strokeWidth="1" strokeOpacity="0.7" />
        <line x1="24" y1="128" x2="102" y2="96" strokeWidth="1" strokeOpacity="0.7" />
        <line x1="24" y1="150" x2="102" y2="122" strokeWidth="1" strokeOpacity="0.7" />
        <line x1="24" y1="172" x2="102" y2="148" strokeWidth="1" strokeOpacity="0.7" />
        <line x1="24" y1="194" x2="102" y2="174" strokeWidth="1" strokeOpacity="0.7" />
        {/* Vertical ribs on left wing */}
        <line x1="48" y1="71" x2="48" y2="216" strokeWidth="0.9" strokeOpacity="0.45" />
        <line x1="74" y1="57" x2="74" y2="216" strokeWidth="0.9" strokeOpacity="0.45" />
      </g>

      {/* Main Out Patient Centre building elevation */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        {/* Main facade wall */}
        <polygon
          points="102,38 518,92 518,218 102,218"
          fill="#ffffff"
          strokeWidth="1.8"
        />
        {/* Parapet cornice band for building lettering */}
        <polygon
          points="102,38 518,92 518,108 102,58"
          fill="#f3f7fd"
          strokeWidth="1.3"
        />
        {/* Roof edge depth */}
        <polyline points="96,38 102,34 522,89" fill="none" strokeWidth="1.4" />

        {/* Facade Lettering along perspective angle */}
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
        >
          CITY CARE HOSPITAL &amp; OUT PATIENT CENTRE
        </text>

        {/* Horizontal floor bands (5 upper floors + ground glass lobby) */}
        <line x1="102" y1="80" x2="518" y2="124" strokeWidth="1.2" />
        <line x1="102" y1="84" x2="518" y2="127" strokeWidth="0.8" strokeOpacity="0.5" />

        <line x1="102" y1="104" x2="518" y2="142" strokeWidth="1.2" />
        <line x1="102" y1="108" x2="518" y2="145" strokeWidth="0.8" strokeOpacity="0.5" />

        <line x1="102" y1="128" x2="518" y2="160" strokeWidth="1.2" />
        <line x1="102" y1="132" x2="518" y2="163" strokeWidth="0.8" strokeOpacity="0.5" />

        <line x1="102" y1="152" x2="518" y2="178" strokeWidth="1.2" />
        <line x1="102" y1="156" x2="518" y2="181" strokeWidth="0.8" strokeOpacity="0.5" />

        <line x1="102" y1="176" x2="518" y2="196" strokeWidth="1.3" />
        <line x1="102" y1="181" x2="518" y2="200" strokeWidth="0.8" strokeOpacity="0.5" />

        {/* Architectural vertical columns */}
        {[136, 172, 208, 244, 280, 316, 352, 388, 424, 460, 492].map((x, idx) => {
          const topY = 58 + ((x - 102) / (518 - 102)) * (108 - 58);
          return (
            <line
              key={x}
              x1={x}
              y1={topY}
              x2={x}
              y2="218"
              strokeWidth={idx % 2 === 0 ? '1.1' : '0.85'}
              strokeOpacity={idx % 2 === 0 ? '0.85' : '0.5'}
            />
          );
        })}

        {/* Subtle window glass hatching on upper storeys */}
        {[114, 148, 184, 220, 256, 292, 328, 364, 400, 436, 472].map((x) => {
          const ratio = (x - 102) / (518 - 102);
          const yTop = 64 + ratio * 48;
          const yGround = 175 + ratio * 22;
          return (
            <g key={`m-${x}`} strokeWidth="0.65" strokeOpacity="0.32">
              <line x1={x} y1={yTop} x2={x} y2={yGround} />
              <line x1={x + 10} y1={yTop + 2} x2={x + 10} y2={yGround} />
            </g>
          );
        })}

        {/* Ground-level glass lobby & Outpatient canopy */}
        <polygon
          points="154,185 320,192 315,198 148,191"
          fill="#eef4fc"
          strokeWidth="1.2"
        />
        <line x1="184" y1="191" x2="184" y2="218" strokeWidth="1.1" />
        <line x1="252" y1="194" x2="252" y2="218" strokeWidth="1.1" />
        <rect x="205" y="195" width="34" height="23" fill="#edf3fb" strokeWidth="1" />
      </g>

      {/* Left sketched palm tree & foliage */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <path d="M84 218C84 198 86 184 90 172" strokeWidth="1.6" />
        <path d="M90 172C76 164 62 168 54 174" strokeWidth="1.2" />
        <path d="M90 172C78 158 65 156 56 160" strokeWidth="1.2" />
        <path d="M90 172C86 154 80 148 72 150" strokeWidth="1.2" />
        <path d="M90 172C102 156 116 156 124 162" strokeWidth="1.2" />
        <path d="M90 172C104 166 118 170 124 178" strokeWidth="1.2" />
        <path
          d="M52 218C54 206 66 202 78 206C88 198 106 202 114 212C122 206 134 210 138 218Z"
          fill="#ffffff"
          strokeWidth="1.2"
        />
      </g>

      {/* Right sketched trees & foliage */}
      <g stroke="#1b3687" strokeLinecap="round" strokeLinejoin="round">
        <path d="M558 218C558 194 556 178 552 162" strokeWidth="1.5" />
        <path d="M552 162C536 154 522 158 514 166" strokeWidth="1.2" />
        <path d="M552 162C540 146 528 144 518 148" strokeWidth="1.2" />
        <path d="M552 162C564 146 578 146 588 154" strokeWidth="1.2" />
        <path d="M552 162C568 158 584 164 592 172" strokeWidth="1.2" />
        <path
          d="M500 218C506 204 520 202 532 208C544 198 564 202 572 212C584 204 598 208 604 218Z"
          fill="#ffffff"
          strokeWidth="1.2"
        />
      </g>

      {/* Foreground walkway & bollards */}
      <g stroke="#1b3687" strokeLinecap="round">
        <line x1="8" y1="218" x2="632" y2="218" strokeWidth="1.4" />
        <line x1="16" y1="226" x2="624" y2="226" strokeWidth="0.9" strokeOpacity="0.45" />
        {[148, 224, 304, 384, 464].map((bx) => (
          <line key={bx} x1={bx} y1="212" x2={bx} y2="222" strokeWidth="2.1" />
        ))}
      </g>
    </svg>
  );
}
