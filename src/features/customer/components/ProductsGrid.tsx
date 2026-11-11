'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSite } from '@/context/SiteContext';
import { getRatingStarsHTML } from '@/lib/utils';
import type { Product } from '@/lib/types';

export default function ProductsGrid() {
  const { products, ready, addToCart } = useSite();

  if (!ready) return <div id="products-container" className="products-grid"></div>;
  if (products.length === 0) {
    return (
      <div id="products-container" className="products-grid">
        <p style={{ textAlign: 'center', color: 'var(--gray-muted)', gridColumn: '1/-1' }}>
          No products available. Please add some via the Admin Dashboard.
        </p>
      </div>
    );
  }

  return (
    <div id="products-container" className="products-grid">
      {products.map((p: Product) => (
        <div className="product-card" key={p.id}>
          <div className="product-image-wrap">
            {p.tag ? <span className="badge-tag">{p.tag}</span> : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image} alt={p.name} className="product-card-img" />
          </div>
          <div className="product-card-info">
            <h3 className="product-card-title">{p.name}</h3>
            <p className="product-card-desc" style={{ marginBottom: '0.5rem' }}>{p.desc}</p>
            {p.nutrition ? (
              <p style={{ fontSize: '0.8rem', color: 'var(--secondary)', marginTop: '0.5rem', fontWeight: 600 }}>
                <i className="fa-solid fa-leaf"></i> {p.nutrition}
              </p>
            ) : null}
            <div className="product-rating" style={{ marginTop: '1rem' }}>
              <span dangerouslySetInnerHTML={{ __html: getRatingStarsHTML(p.rating || 0) }} />
              <span>{p.rating} ({p.reviewsCount} reviews)</span>
            </div>
            <div className="product-card-footer">
              <div className="price-tag">
                ₹{p.price}{' '}
                {p.strikePrice ? (
                  <del style={{ color: 'var(--gray-muted)', fontSize: '0.85rem', fontWeight: 500, marginLeft: '0.5rem' }}>
                    ₹{p.strikePrice}
                  </del>
                ) : null}{' '}
                <span style={{ display: 'block', fontSize: '0.75rem', marginTop: '0.15rem' }}>/ {p.weight}</span>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => addToCart(p.id, 1)}
                style={{ padding: '0.65rem 1.25rem', fontSize: '0.9rem' }}
              >
                <i className="fa-solid fa-cart-plus"></i> Add
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
