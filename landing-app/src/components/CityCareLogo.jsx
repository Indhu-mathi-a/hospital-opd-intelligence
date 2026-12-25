export function CityCareLogo({ className = 'h-10 w-10', variant = 'mint' }) {
  const tileBg = variant === 'white' ? '#FFFFFF' : '#EAF8EE';
  const crossFill = '#1B3687';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="City Care Hospital logo"
      className={className}
    >
      <rect x="2" y="2" width="60" height="60" rx="16" fill={tileBg} />
      <rect x="23" y="11" width="18" height="42" rx="4.5" fill={crossFill} />
      <rect x="11" y="23" width="42" height="18" rx="4.5" fill={crossFill} />
      <path
        d="M17.5 39.5C26.5 39.5 34.5 32.5 39.5 21.5"
        stroke={tileBg}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M24.5 44.5C32 42.5 37.5 34.5 40.5 22"
        stroke={tileBg}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
