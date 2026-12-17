import React from 'react';

/**
 * Dedicated Brand Emblem for the Maw3idi Practitioner / Doctor Zone ("Espace Médecin").
 * Distinct from the patient calendar logo: features a crisp vector medical stethoscope
 * inside a Maw3idi teal-blue gradient badge + "PRO" practitioner indicator.
 */
export default function DoctorBrandLogo({
  lang = 'fr',
  size = 'md', // 'sm' | 'md' | 'lg'
  theme = 'dark', // 'dark' (navy/teal header) | 'light' (white header)
  showSubtitle = false,
  showProBadge = true
}) {
  const isAr = lang === 'ar';

  const boxSizes = {
    sm: 'w-8 h-8 rounded-xl',
    md: 'w-9 h-9 sm:w-10 sm:h-10 rounded-xl',
    lg: 'w-10 h-10 sm:w-11 sm:h-11 rounded-2xl'
  };

  const iconSizes = {
    sm: 'w-4.5 h-4.5',
    md: 'w-5 h-5 sm:w-5.5 sm:h-5.5',
    lg: 'w-6 h-6'
  };

  const textSizes = {
    sm: 'text-sm sm:text-base',
    md: 'text-base sm:text-lg',
    lg: 'text-lg sm:text-2xl'
  };

  return (
    <div className="inline-flex items-center gap-2 sm:gap-2.5 select-none">
      {/* Medical Stethoscope Gradient Emblem */}
      <div
        className={`${boxSizes[size] || boxSizes.md} relative shrink-0 bg-gradient-to-br from-[#00A896] via-[#02889B] to-[#0086CD] flex items-center justify-center shadow-md shadow-teal-950/30 ring-1 ring-white/25 group-hover:scale-105 transition-transform duration-200`}
      >
        {/* Crisp Vector Stethoscope SVG */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${iconSizes[size] || iconSizes.md} text-white drop-shadow-xs`}
        >
          {/* Earpieces */}
          <path
            d="M5.5 3.5H4.5C3.95 3.5 3.5 3.95 3.5 4.5V8.5C3.5 11.54 5.96 14 9 14C12.04 14 14.5 11.54 14.5 8.5V4.5C14.5 3.95 14.05 3.5 13.5 3.5H12.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="5.8" cy="3.5" r="1.15" fill="currentColor" />
          <circle cx="12.2" cy="3.5" r="1.15" fill="currentColor" />
          {/* Tubing to Chestpiece */}
          <path
            d="M9 14V16.75C9 19.1 10.9 21 13.25 21H14.75C17.1 21 19 19.1 19 16.75V14.2"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Diaphragm / Chestpiece */}
          <circle
            cx="19"
            cy="11.8"
            r="2.4"
            fill="white"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="19" cy="11.8" r="0.9" fill="currentColor" />
        </svg>

        {/* Subtle Medical Cross Corner Pill */}
        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-white text-[#00897B] shadow-xs flex items-center justify-center text-[9px] font-black leading-none">
          +
        </span>
      </div>

      {/* Brand Wordmark + PRO Medical Tag */}
      <div className="leading-tight min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`${textSizes[size] || textSizes.md} font-black tracking-tight whitespace-nowrap ${
              theme === 'light' ? 'text-slate-900 dark:text-white' : 'text-white'
            }`}
          >
            {isAr ? (
              'موعدي'
            ) : theme === 'light' ? (
              <>
                Maw<span className="text-[#00A896]">3idi</span>
              </>
            ) : (
              <>
                Maw<span className="text-teal-300">3idi</span>
              </>
            )}
          </span>

          {showProBadge && (
            <span
              className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md leading-none ${
                theme === 'light'
                  ? 'bg-teal-100 text-teal-800 border border-teal-200 dark:bg-teal-950/80 dark:text-teal-300 dark:border-teal-800'
                  : 'bg-teal-400/20 text-teal-200 border border-teal-300/35'
              }`}
            >
              {isAr ? 'طبيب' : 'PRO'}
            </span>
          )}
        </div>

        {showSubtitle && (
          <div
            className={`text-[10px] font-bold truncate ${
              theme === 'light' ? 'text-slate-500 dark:text-slate-400' : 'text-teal-100/90'
            }`}
          >
            {isAr ? 'فضاء الأطباء' : 'Espace Médecin'}
          </div>
        )}
      </div>
    </div>
  );
}
