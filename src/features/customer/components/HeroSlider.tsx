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

  // Golden banana tree botanical sketch — fine-line illustration style
  const BananaTreeSketch = ({ side }: { side: 'left' | 'right' }) => (
    <svg
      className={`banana-sketch banana-sketch-${side}`}
      viewBox="0 0 200 400"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMidYMax meet"
    >
      {/* Pseudostem — fine line with ring marks */}
      <path
        d="M85 400 C 82 320, 86 240, 92 100 L 108 100 C 114 240, 110 320, 107 400 Z"
        stroke="#D4AF37"
        strokeWidth="1.2"
        fill="none"
        opacity="0.6"
      />
      {/* Ring marks on pseudostem */}
      <g stroke="#D4AF37" strokeWidth="0.8" opacity="0.4">
        <path d="M84 380 Q 100 385 116 380" />
        <path d="M83 350 Q 100 355 117 350" />
        <path d="M83 320 Q 100 325 117 320" />
        <path d="M84 290 Q 100 295 116 290" />
        <path d="M85 260 Q 100 265 115 260" />
        <path d="M86 230 Q 100 235 114 230" />
        <path d="M87 200 Q 100 205 113 200" />
        <path d="M88 170 Q 100 175 112 170" />
        <path d="M89 140 Q 100 145 111 140" />
        <path d="M90 110 Q 100 115 110 110" />
      </g>

      {/* Crown leaves — curved banana leaf outlines */}
      {/* Left fan leaves */}
      <g stroke="#D4AF37" strokeWidth="1" fill="none" opacity="0.7">
        {/* Leaf 1 — outer left */}
        <path d="M95 105 C 55 115, 20 80, 12 35 C 60 55, 88 85, 95 105 Z" />
        <path d="M92 100 C 70 95, 50 85, 30 70" strokeWidth="0.6" opacity="0.5" />
        <path d="M85 95 C 70 88, 55 78, 40 65" strokeWidth="0.5" opacity="0.4" />
        {/* Leaf 2 — mid left */}
        <path d="M92 115 C 60 130, 35 115, 22 85 C 55 100, 80 110, 92 115 Z" />
        <path d="M88 112 C 70 108, 55 100, 40 88" strokeWidth="0.6" opacity="0.5" />
        {/* Leaf 3 — inner left */}
        <path d="M90 125 C 65 145, 48 140, 35 118 C 58 128, 75 122, 88 118 Z" />
        {/* Leaf 4 — lower left */}
        <path d="M88 135 C 70 155, 60 158, 50 145 C 65 152, 78 148, 86 138 Z" />
      </g>

      {/* Right fan leaves */}
      <g stroke="#D4AF37" strokeWidth="1" fill="none" opacity="0.7">
        {/* Leaf 5 — outer right */}
        <path d="M105 105 C 145 115, 180 80, 188 35 C 140 55, 112 85, 105 105 Z" />
        <path d="M108 100 C 130 95, 150 85, 170 70" strokeWidth="0.6" opacity="0.5" />
        <path d="M115 95 C 130 88, 145 78, 160 65" strokeWidth="0.5" opacity="0.4" />
        {/* Leaf 6 — mid right */}
        <path d="M108 115 C 140 130, 165 115, 178 85 C 145 100, 120 110, 108 115 Z" />
        <path d="M112 112 C 130 108, 145 100, 160 88" strokeWidth="0.6" opacity="0.5" />
        {/* Leaf 7 — inner right */}
        <path d="M110 125 C 135 145, 152 140, 165 118 C 142 128, 125 122, 112 118 Z" />
        {/* Leaf 8 — lower right */}
        <path d="M112 135 C 130 155, 140 158, 150 145 C 135 152, 122 148, 114 138 Z" />
      </g>

      {/* Central upright young leaves */}
      <g stroke="#D4AF37" strokeWidth="0.9" fill="none" opacity="0.6">
        {/* Center leaf */}
        <path d="M100 100 C 95 60, 98 25, 103 8 C 108 50, 106 80, 100 100 Z" />
        <path d="M100 95 C 98 70, 99 45, 101 20" strokeWidth="0.5" opacity="0.4" />
        {/* Left center leaf */}
        <path d="M92 105 C 82 65, 85 30, 92 15 C 100 55, 97 85, 94 105 Z" />
        {/* Right center leaf */}
        <path d="M108 105 C 118 65, 115 30, 108 15 C 100 55, 103 85, 106 105 Z" />
      </g>

      {/* Base collar */}
      <path
        d="M82 95 L 118 95 L 124 125 L 76 125 Z"
        stroke="#D4AF37"
        strokeWidth="1"
        fill="none"
        opacity="0.5"
      />
    </svg>
  );

  // Additional delicate leaf outline for corners
  const CornerLeaf = ({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) => (
    <svg
      className={`corner-leaf corner-leaf-${position}`}
      viewBox="0 0 60 80"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M30 75 C 30 75 12 58 12 35 C 12 21 18 14 30 7 C 42 14 48 21 48 35 C 48 58 30 75 30 75 Z"
        stroke="#D4AF37"
        strokeWidth="0.8"
        fill="none"
        opacity="0.35"
      />
      <path
        d="M30 12 V 70"
        stroke="#D4AF37"
        strokeWidth="0.5"
        opacity="0.25"
      />
      <path
        d="M30 25 L 22 20 M30 32 L 38 27 M30 40 L 20 35"
        stroke="#D4AF37"
        strokeWidth="0.4"
        opacity="0.2"
      />
    </svg>
  );

  return (
    <section className="hero-section">
      {/* Golden botanical line-art decorations — positioned at hero-section edges, outside carousel */}
      <BananaTreeSketch side="left" />
      <BananaTreeSketch side="right" />
      <CornerLeaf position="tl" />
      <CornerLeaf position="tr" />
      <CornerLeaf position="bl" />
      <CornerLeaf position="br" />
      <div className="hero-container">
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
      </div>
    </section>
  );
}
