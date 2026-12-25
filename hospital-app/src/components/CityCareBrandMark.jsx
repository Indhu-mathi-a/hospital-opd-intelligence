import { CityCareLogo } from './CityCareLogo';

export function CityCareBrandMark({
  subtitle = 'We care. Smarter OPD. Better experience.',
  compact = false,
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <CityCareLogo className={compact ? 'mb-2 h-11 w-11' : 'mb-2.5 h-14 w-14'} />
      <span className="text-[12px] font-black uppercase tracking-[0.22em] text-[#1b3687]">
        City Care
      </span>

      <div className={`mt-0.5 flex items-center justify-center ${compact ? 'gap-0.5' : 'gap-0.5'}`}>
        <span
          className={`flex items-center justify-center rounded-full border-[#1b3687] ${
            compact ? 'h-9 w-9 border-[3.5px]' : 'h-11 w-11 border-[4.5px]'
          }`}
        >
          <svg
            viewBox="0 0 36 22"
            fill="none"
            className={`animate-ecg-pulse ${compact ? 'h-5 w-7' : 'h-6 w-8'}`}
            aria-hidden="true"
          >
            <path
              d="M2 12H8.5L11.5 5L15.5 18L19.5 8.5L22.5 12H29.5"
              stroke="#1b3687"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="31.5" cy="12" r="2.3" fill="#1b3687" />
          </svg>
        </span>
        <span
          className={`font-black leading-none tracking-[-0.04em] text-[#1b3687] ${
            compact ? 'text-[34px]' : 'text-[42px]'
          }`}
        >
          PD
        </span>
      </div>

      {subtitle && (
        <p className="mt-2 text-xs font-semibold tracking-tight text-[#1b3687] sm:text-sm">
          {subtitle}
        </p>
      )}
    </div>
  );
}
