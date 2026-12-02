'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Ports initScrollAnimations + initWhyChooseReveal + initAnnouncementBar from main.js
export default function SiteEffects() {
  const pathname = usePathname();

  useEffect(() => {
    // Scroll animations (initScrollAnimations)
    const animatedElements = document.querySelectorAll(
      'section, .why-choose-card, .product-card, .testimonials-grid .review-card, .contact-box, .contact-details, .calculator-container, .admin-card, .story-block, .timeline-item, .accordion-item',
    );
    animatedElements.forEach((element, index) => {
      const el = element as HTMLElement;
      if (!el.classList.contains('animate-on-scroll')) {
        el.classList.add('animate-on-scroll');
        el.style.transitionDelay = `${index * 0.1}s`;
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('animate');
            observer.unobserve(entry.target);
          }
        });
      },
      { root: null, rootMargin: '0px', threshold: 0.1 },
    );

    document.querySelectorAll('.animate-on-scroll').forEach((el) => observer.observe(el));

    // Why-choose reveal (initWhyChooseReveal)
    const revealItems = document.querySelectorAll('.why-choose-reveal');
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.18, rootMargin: '0px 0px -40px 0px' },
    );
    revealItems.forEach((el) => revealObserver.observe(el));

    // Announcement bar rotation (initAnnouncementBar)
    const announcementBar = document.querySelector('.announcement-bar');
    if (announcementBar) {
      const messages = document.querySelectorAll('.announcement-text');
      if (messages.length > 0) {
        let currentIndex = 0;
        const handleAnimationEnd = (e: Event) => {
          if ((e as AnimationEvent).animationName === 'fadeOut') {
            messages[currentIndex].classList.remove('active');
            currentIndex = (currentIndex + 1) % messages.length;
            messages[currentIndex].classList.add('active');
          }
        };
        messages.forEach((msg) => msg.addEventListener('animationend', handleAnimationEnd));
      }
    }

    return () => observer.disconnect();
  }, [pathname]);

  return null;
}
