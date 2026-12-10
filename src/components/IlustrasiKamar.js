export default function IlustrasiKamar({ className = 'h-32 w-full' }) {
  return (
    <svg
      viewBox="0 0 280 140"
      className={`rounded-xl border-2 border-[#1B5E3A] bg-[#DCEAD7] ${className}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="0" y="108" width="280" height="32" fill="#D4C29E" />
      <line x1="0" y1="108" x2="280" y2="108" stroke="#183626" strokeWidth="3" />
      <rect x="192" y="16" width="62" height="56" rx="2" fill="#CDE5F5" stroke="#183626" strokeWidth="3" />
      <line x1="223" y1="16" x2="223" y2="72" stroke="#183626" strokeWidth="3" />
      <line x1="192" y1="44" x2="254" y2="44" stroke="#183626" strokeWidth="3" />
      <rect x="26" y="64" width="124" height="44" rx="8" fill="#FFFFFF" stroke="#183626" strokeWidth="3" />
      <rect x="38" y="72" width="32" height="16" rx="5" fill="#F7D02C" stroke="#183626" strokeWidth="2.5" />
      <rect x="200" y="84" width="46" height="24" rx="2" fill="#B67E43" stroke="#183626" strokeWidth="3" />
    </svg>
  );
}