'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSite } from '@/context/SiteContext';

export default function Footer() {
  const { showToast } = useSite();
  const [email, setEmail] = useState('');

  const onNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    // Preserve original behavior: confirmation message + reset
    window.alert('Thank you for subscribing! Your 10% coupon code is: FRUITINGO10');
    setEmail('');
    showToast('success', 'Thank you for subscribing! Your 10% coupon code is: FRUITINGO10');
  };

  return (
    <footer>
      <div className="footer-container">
        <div className="footer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/fruitingo_footer_logo.png" alt="Fruitingo Logo" className="footer-logo-img" />
          <p>Pure, organic, and locally sourced Nendran banana powder to enrich your family&apos;s lifestyle. Supporting local farmers in India.</p>
          <div className="footer-socials">
            <a href="https://wa.me/8508991426" className="social-btn" aria-label="WhatsApp"><i className="fa-brands fa-whatsapp"></i></a>
            <a href="https://www.instagram.com/fruitingo_?igsi=d2xtMjhsNTN6M3V6" target="_blank" rel="noreferrer" className="social-btn" aria-label="Instagram"><i className="fa-brands fa-instagram"></i></a>
            <a href="https://t.me/fruitingo" className="social-btn" aria-label="Telegram"><i className="fa-brands fa-telegram"></i></a>
          </div>
        </div>

        <div className="footer-links">
          <h4>Quick Links</h4>
          <ul>
            <li><Link href="/">Home</Link></li>
            <li><Link href="/product">Nutritional Details</Link></li>
            <li><Link href="/about">Our Story</Link></li>
          </ul>
        </div>

        <div className="footer-links">
          <h4>Help &amp; Info</h4>
          <ul>
            <li><Link href="/about#faq">FAQs &amp; Usage</Link></li>
            <li><a href="#">Shipping Policy</a></li>
            <li><a href="#">Terms &amp; Conditions</a></li>
          </ul>
        </div>

        <div className="footer-newsletter">
          <h4>Stay Healthy</h4>
          <p>Subscribe to receive organic recipes, dosage charts, and limited-time discount codes.</p>
          <form className="newsletter-form" onSubmit={onNewsletter}>
            <input
              type="email"
              placeholder="Enter email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit">Join</button>
          </form>
        </div>
      </div>

      <div className="footer-bottom">
        <p>&copy; 2026 Fruitingo Foods Pvt Ltd. All rights reserved.</p>
        <p>Made with 💚 for local organic farming.</p>
      </div>
    </footer>
  );
}
