'use client';

import { useEffect, useState } from 'react';
import { getRatingStarsHTML, sortedReviews } from '@/lib/utils';
import { useSite } from '@/context/SiteContext';

// Ports initSlider from main.js
export default function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const slides = [
    {
      img: '/images/fruitingo_product.jpg',
      alt: 'Fruitingo Premium Nendran Banana Powder',
      title: 'Fruitingo Banana Powder',
      text: '100% Pure, Organic Nendran Banana Powder. Sourced directly from farms, sun-dried and finely ground.',
      cta: { href: '#shop', label: 'Shop Now', cls: 'btn-primary' },
    },
    {
      img: '/images/fruitingo_farm.jpg',
      alt: 'Organic Banana Farms in Western Ghats',
      title: 'Western Ghats Sourcing',
      text: 'Harvested by local agricultural clusters. Sourced ethically under organic farming guidelines.',
      cta: { href: '/about', label: 'Our Sourcing Story', cls: 'btn-secondary' },
    },
    {
      img: '/images/fruitingo_porridge.jpg',
      alt: 'Steaming bowl of Nendran Banana Porridge',
      title: 'Nourishing First Foods',
      text: 'Gentle on infant tummies. High in potassium, calcium, and essential prebiotic fiber.',
      cta: { href: '/product', label: 'Nutritional Details', cls: 'btn-primary' },
    },
    {
      img: '/images/fruitingo_kitchen.jpg',
      alt: 'Fresh Nendran banana recipe ingredients',
      title: 'Gluten-Free Baking Alternative',
      text: 'Perfect healthy flour substitute for banana bread, pancakes, cookies, and high-protein shakes.',
      cta: { href: '#shop', label: 'View Packs', cls: 'btn-primary' },
    },
  ];

  useEffect(() => {
    const id = setInterval(() => setCurrent((c) => (c + 1) % slides.length), 5000);
    return () => clearInterval(id);
  }, [slides.length]);

  const show = (i: number) => setCurrent(((i % slides.length) + slides.length) % slides.length);

  return (
    <section
      className="slider-section"
      onMouseEnter={() => {}}
      onMouseLeave={() => {}}
    >
      <div className="slider-wrapper">
        {slides.map((s, i) => (
          <div key={i} className={`slide${i === current ? ' active' : ''}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.img} alt={s.alt} />
            <div className="slide-overlay"></div>
            <div className="slide-caption">
              <h2>{s.title}</h2>
              <p>{s.text}</p>
              {s.cta.href.startsWith('#') ? (
                <a href={s.cta.href} className={`btn ${s.cta.cls}`}>{s.cta.label}</a>
              ) : (
                <a href={s.cta.href} className={`btn ${s.cta.cls}`}>{s.cta.label}</a>
              )}
            </div>
          </div>
        ))}
      </div>
      <button className="slider-arrow prev" aria-label="Previous Slide" onClick={() => show(current - 1)}>
        <i className="fa-solid fa-chevron-left"></i>
      </button>
      <button className="slider-arrow next" aria-label="Next Slide" onClick={() => show(current + 1)}>
        <i className="fa-solid fa-chevron-right"></i>
      </button>
      <div className="slider-dots">
        {slides.map((_, i) => (
          <button
            key={i}
            className={`slider-dot${i === current ? ' active' : ''}`}
            data-slide={i}
            onClick={() => show(i)}
          ></button>
        ))}
      </div>
    </section>
  );
}
