'use client';

import { ReactNode, useEffect, useRef } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function SmoothScroll({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
    let lenis: Lenis | null = null;
    let handleAnchorClick: ((e: MouseEvent) => void) | null = null;
    let onTick: ((time: number) => void) | null = null;

    if (!isReducedMotion && !isTouchDevice) {
      lenis = new Lenis({
        duration: 1.2,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        orientation: 'vertical',
        gestureOrientation: 'vertical',
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 2,
      });

      lenis.on('scroll', ScrollTrigger.update);
      lenisRef.current = lenis;

      handleAnchorClick = (e: MouseEvent) => {
        const target = (e.target as HTMLElement).closest('a');
        if (target && target.hash && target.pathname === window.location.pathname) {
          const el = document.querySelector(target.hash);
          if (el) {
            e.preventDefault();
            lenis?.scrollTo(el as HTMLElement, { offset: -80, duration: 1.2 });
          }
        }
      };
      document.addEventListener('click', handleAnchorClick);

      onTick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(onTick);
      gsap.ticker.lagSmoothing(0);
    } else {
      ScrollTrigger.config({ limitCallbacks: true });
    }

    return () => {
      if (handleAnchorClick) {
        document.removeEventListener('click', handleAnchorClick);
      }
      if (onTick) {
        gsap.ticker.remove(onTick);
      }
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  return <>{children}</>;
}
