import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable horizontal pill/card list with:
 * - Left & Right navigation arrows (visible whenever content overflows)
 * - Gentle automatic ping-pong scrolling animation (60fps rAF)
 * - Instant pause on user touch, hover, pointer, wheel, or manual arrow click
 *   with automatic resume after 5.5s of idle time.
 */
export default function AutoScrollPillRow({
  children,
  className = '',
  innerClassName = '',
  variant = 'teal', // 'teal' (on teal/dark hero header) | 'light' (on light/dark page surface)
  autoScrollSpeed = 0.42, // px per animation frame (~25px/s at 60fps)
  stepPx = 190,
  ariaLabel = 'Liste horizontale'
}) {
  const scrollerRef = useRef(null);
  const pausedUntilRef = useRef(0);
  const directionRef = useRef(1);
  const pauseEndHoldRef = useRef(0);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setHasOverflow(false);
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setHasOverflow(true);
    const pos = Math.abs(el.scrollLeft);
    setCanScrollLeft(pos > 4);
    setCanScrollRight(pos < maxScroll - 4);
  }, []);

  const pauseAutoScroll = useCallback((ms = 5500) => {
    pausedUntilRef.current = Date.now() + ms;
  }, []);

  const scrollByStep = useCallback(
    (dir) => {
      const el = scrollerRef.current;
      if (!el) return;
      pauseAutoScroll(6000);
      const isRtl = typeof window !== 'undefined' && window.getComputedStyle(el).direction === 'rtl';
      const delta = (isRtl ? -dir : dir) * stepPx;
      el.scrollBy({ left: delta, behavior: 'smooth' });
    },
    [pauseAutoScroll, stepPx]
  );

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollState();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null;
    if (ro) ro.observe(el);
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);

    let rafId = null;
    let lastTs = 0;

    const tick = (ts) => {
      rafId = window.requestAnimationFrame(tick);
      if (!el || document.hidden) return;
      const now = Date.now();
      if (now < pausedUntilRef.current || now < pauseEndHoldRef.current) {
        lastTs = ts;
        return;
      }

      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 8) return;

      const dt = lastTs ? Math.min(48, ts - lastTs) : 16;
      lastTs = ts;
      const move = autoScrollSpeed * (dt / 16.67) * directionRef.current;

      const isRtl = window.getComputedStyle(el).direction === 'rtl';
      const prevLeft = el.scrollLeft;
      el.scrollLeft = prevLeft + (isRtl ? -move : move);

      const absPos = Math.abs(el.scrollLeft);
      if (directionRef.current > 0 && absPos >= maxScroll - 2) {
        directionRef.current = -1;
        pauseEndHoldRef.current = now + 1800;
      } else if (directionRef.current < 0 && absPos <= 2) {
        directionRef.current = 1;
        pauseEndHoldRef.current = now + 1800;
      }
    };

    // Start gently after 1.5s so initial render stays crisp
    pausedUntilRef.current = Date.now() + 1500;
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [autoScrollSpeed, updateScrollState]);

  const btnBase =
    variant === 'teal'
      ? 'bg-white/95 dark:bg-slate-800/95 text-[#032b43] dark:text-white border border-white/80 dark:border-slate-700 shadow-md hover:bg-white'
      : 'bg-white/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700';

  return (
    <div
      className={`relative flex items-center gap-1.5 w-full min-w-0 ${className}`}
      onMouseEnter={() => pauseAutoScroll(8000)}
      onTouchStart={() => pauseAutoScroll(6000)}
      onWheel={() => pauseAutoScroll(5500)}
      aria-label={ariaLabel}
    >
      {/* Left Navigation Arrow (shown only when list overflows on smaller screens) */}
      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          aria-label="Défiler vers la gauche"
          className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer z-10 ${btnBase} ${
            canScrollLeft ? 'opacity-100' : 'opacity-35'
          }`}
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
        </button>
      )}

      {/* Scrollable Pills Track */}
      <div
        ref={scrollerRef}
        className={`flex-1 min-w-0 overflow-x-auto no-scrollbar flex items-center gap-2 py-0.5 touch-pan-x ${innerClassName}`}
      >
        {children}
      </div>

      {/* Right Navigation Arrow (shown only when list overflows on smaller screens) */}
      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          aria-label="Défiler vers la droite"
          className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer z-10 ${btnBase} ${
            canScrollRight ? 'opacity-100' : 'opacity-35'
          }`}
        >
          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
        </button>
      )}
    </div>
  );
}
