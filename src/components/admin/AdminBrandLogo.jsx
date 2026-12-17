import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Dedicated Maw3idi Admin Console Brand Logo
 * Sleek Shield + Command Pulse Emblem matching the Maw3idi PRO design system.
 */
export default function AdminBrandLogo({ compact = false }) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  return (
    <div className="flex items-center gap-2.5 select-none">
      {/* Vector Shield + Admin Emblem */}
      <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-[#06243b] via-[#0b3954] to-[#0d5c63] border border-white/30 shadow-md flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-6 h-6"
          aria-hidden="true"
        >
          {/* Outer Security Shield */}
          <path
            d="M16 3L6 7.2V15.4C6 21.8 10.2 27.3 16 29C21.8 27.3 26 21.8 26 15.4V7.2L16 3Z"
            fill="url(#adminShieldGrad)"
            stroke="#5eead4"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Inner Medical/Admin Pulse Check */}
          <path
            d="M11.2 16.2L14.4 19.4L21 12.6"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <defs>
            <linearGradient id="adminShieldGrad" x1="6" y1="3" x2="26" y2="29" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0ea5e9" stopOpacity="0.45" />
              <stop offset="1" stopColor="#00a896" stopOpacity="0.85" />
            </linearGradient>
          </defs>
        </svg>
        {/* Gold Admin Star Dot */}
        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-[#00A896] flex items-center justify-center text-[8px] font-black text-slate-950 shadow-xs">
          ★
        </span>
      </div>

      {!compact && (
        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="font-black text-white text-base tracking-tight group-hover:text-teal-100 transition-colors">
              {isAr ? 'موعدي' : 'Maw3idi'}
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-amber-400/95 text-slate-950 text-[9.5px] font-black uppercase tracking-wider shadow-xs">
              {isAr ? 'الإدارة' : 'ADMIN'}
            </span>
          </div>
          <div className="text-[9.5px] font-bold text-teal-100/95 tracking-widest uppercase">
            {isAr ? 'لوحة التحكم المركزية' : 'MAW3IDI CONSOLE'}
          </div>
        </div>
      )}
    </div>
  );
}
