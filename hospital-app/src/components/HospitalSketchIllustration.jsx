import sketchImg from '../assets/city-care-hospital-sketch.jpg';

export function HospitalSketchIllustration({ className = '' }) {
  return (
    <div
      className={`relative overflow-hidden select-none animate-sketch-enter ${className}`}
      aria-label="Architectural pen-and-ink illustration of City Care Hospital Out Patient Centre"
    >
      <img
        src={sketchImg}
        alt="City Care Hospital - Out Patient Centre architectural sketch"
        loading="eager"
        decoding="async"
        className="block w-full h-auto mix-blend-multiply animate-sketch-float"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-sketch-sheen"
      />
    </div>
  );
}
