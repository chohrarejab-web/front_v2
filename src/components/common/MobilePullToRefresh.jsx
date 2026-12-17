import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { isMobileApp, triggerHaptic } from '../../utils/mobilePlatform';

const PULL_THRESHOLD = 68;
const MAX_PULL = 112;

function hasScrollableParentWithScroll(el) {
  let node = el;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.scrollTop > 2) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY || '')) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function isIgnoredTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      '.leaflet-container, [role="dialog"], .modal-overlay, canvas, input, textarea, select, [data-no-pull-refresh="true"]'
    )
  );
}

export default function MobilePullToRefresh() {
  const { refreshNotifications } = useSocket();
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const pullingRef = useRef(false);
  const hapticFiredRef = useRef(false);
  const refreshingRef = useRef(false);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isTouchCapable = isMobileApp() || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (!isTouchCapable) return;

    const onTouchStart = (e) => {
      if (refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      if (scrollTop > 2) return;
      if (isIgnoredTarget(e.target)) return;
      if (hasScrollableParentWithScroll(e.target)) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      pullingRef.current = true;
      hapticFiredRef.current = false;
    };

    const onTouchMove = (e) => {
      if (!pullingRef.current || refreshingRef.current) return;
      const touch = e.touches[0];
      const deltaY = touch.clientY - startYRef.current;
      const deltaX = Math.abs(touch.clientX - startXRef.current);

      // Cancel if user is scrolling horizontally or scrolling up
      if (deltaY <= 0 || (deltaX > 18 && deltaX > deltaY)) {
        pullingRef.current = false;
        setPullDistance(0);
        return;
      }

      const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      if (scrollTop > 2) {
        pullingRef.current = false;
        setPullDistance(0);
        return;
      }

      // Smooth rubber-band resistance
      const damped = Math.min(MAX_PULL, Math.round(deltaY * 0.48));
      if (damped > 6) {
        if (e.cancelable) e.preventDefault();
        setPullDistance(damped);
        if (damped >= PULL_THRESHOLD && !hapticFiredRef.current) {
          hapticFiredRef.current = true;
          triggerHaptic('light');
        }
      }
    };

    const onTouchEnd = () => {
      if (!pullingRef.current) return;
      pullingRef.current = false;

      setPullDistance((currentPull) => {
        if (currentPull >= PULL_THRESHOLD && !refreshingRef.current) {
          setRefreshing(true);
          refreshingRef.current = true;
          triggerHaptic('medium');

          try {
            refreshNotifications?.();
            window.dispatchEvent(new CustomEvent('maw3idi:pull-refresh'));
          } catch {}

          setTimeout(() => {
            window.location.reload();
          }, 520);

          return 62;
        }
        return 0;
      });
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [refreshNotifications]);

  if (pullDistance <= 4 && !refreshing) return null;

  const progress = Math.min(1, pullDistance / PULL_THRESHOLD);
  const translateY = refreshing ? 56 : Math.max(-44, pullDistance - 36);
  const rotation = Math.round(progress * 300);

  return (
    <div
      className="fixed top-0 left-1/2 z-[9999] pointer-events-none select-none"
      style={{
        transform: `translate3d(-50%, ${translateY}px, 0)`,
        transition: pullingRef.current ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        opacity: Math.min(1, progress * 1.35)
      }}
      aria-hidden="true"
    >
      <div className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.22)] border border-slate-200/80 dark:border-slate-700 flex items-center justify-center">
        <RotateCw
          className={`w-5 h-5 stroke-[2.5] ${
            refreshing
              ? 'text-[#00A896] animate-spin'
              : progress >= 1
                ? 'text-[#00A896]'
                : 'text-slate-800 dark:text-slate-100'
          }`}
          style={refreshing ? undefined : { transform: `rotate(${rotation}deg)` }}
        />
      </div>
    </div>
  );
}
