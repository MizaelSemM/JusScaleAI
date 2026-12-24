"use client";

import { useEffect } from "react";

type ScrollMotionProps = {
  className?: string;
};

/**
 * Progresso de leitura e revelação de elementos [data-reveal] ao rolar.
 * Sem JavaScript ou com prefers-reduced-motion, todo o conteúdo permanece visível.
 */
export function ScrollMotion({ className }: ScrollMotionProps) {
  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (reducedMotion.matches) {
      return;
    }

    root.classList.add("motion-ready");

    const targets = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal]"),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-reveal-visible", "true");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );

    for (const target of targets) {
      observer.observe(target);
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      const maxScroll = root.scrollHeight - window.innerHeight;
      const progress =
        maxScroll > 0
          ? Math.min(1, Math.max(0, window.scrollY / maxScroll))
          : 0;
      root.style.setProperty("--scroll-progress", progress.toFixed(4));
    };
    const scheduleUpdate = () => {
      if (frame === 0) {
        frame = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }
      root.classList.remove("motion-ready");
      root.style.removeProperty("--scroll-progress");
      for (const target of targets) {
        target.removeAttribute("data-reveal-visible");
      }
    };
  }, []);

  return (
    <div aria-hidden="true" className={className} data-scroll-progress="" />
  );
}
