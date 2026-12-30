import sketchImg from '../assets/city-care-hospital-sketch.jpg';

export function HospitalSketchIllustration({ className = '' }) {
  return (
    <div
      className={`relative aspect-[16/9] w-full overflow-hidden select-none bg-white ${className}`}
      aria-label="Architectural royal-blue pen-and-ink illustration of City Care Hospital"
    >
      <img
        src={sketchImg}
        alt="City Care Hospital architectural sketch"
        loading="eager"
        decoding="async"
        className="block h-full w-full object-contain"
      />
    </div>
  );
}
