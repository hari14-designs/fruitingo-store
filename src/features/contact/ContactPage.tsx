'use client';

import { useState } from 'react';
import '@/features/contact/contact.css';
import { useSite } from '@/context/SiteContext';

export default function ContactPage() {
  const { setContactMessages } = useSite();
  const [form, setForm] = useState({ name: '', email: '', phone: '', msg: '' });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();
    const message = form.msg.trim();

    if (!name || !email || !phone || !message) {
      window.alert('Please fill in all fields.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      window.alert('Please enter a valid email address.');
      return;
    }

    const newMessage = {
      id: Date.now().toString(),
      name,
      email,
      phone,
      message,
      date: new Date().toLocaleString(),
      status: 'New',
      createdAt: Date.now(),
    };
    setContactMessages((prev) => [...prev, newMessage]);
    window.alert('Thank you! Your message has been received. Our team will contact you back in 24 hours.');
    setForm({ name: '', email: '', phone: '', msg: '' });
  };

  const inputStyle = { color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' } as const;
  // Public contact email is a separate, non-sensitive value — never ADMIN_EMAIL.
  const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL || '';

  return (
    <>
      <section className="contact-hero">
        <h1>Contact Us</h1>
        <p>Have questions about Fruitingo Nendran Banana Powder? Our team is here to help you with nutritional advice, orders, and product information.</p>
      </section>

      <div className="contact-container">
        <div className="contact-details-section">
          <h2>Contact Details</h2>
          <div className="contact-details-divider"></div>
          <div className="contact-info-list">
            <div className="contact-info-item">
              <span className="contact-info-label">Phone</span> — <span className="contact-info-value"><a href="tel:+918508991426" style={{ color: 'var(--gray-dark)', textDecoration: 'none', transition: 'color 0.2s ease' }}>8508991426</a></span>
            </div>
            <div className="contact-info-item">
              <span className="contact-info-label">Customer Support</span> — <span className="contact-info-value"><a href="tel:+916380606829" style={{ color: 'var(--gray-dark)', textDecoration: 'none', transition: 'color 0.2s ease' }}>+91 63806 06829</a></span>
            </div>
            <div className="contact-info-item">
              <span className="contact-info-label">Email</span> — <span className="contact-info-value">{contactEmail ? <a href={`mailto:${contactEmail}`}>{contactEmail}</a> : 'Use the form below'}</span>
            </div>
          </div>
          <div className="support-hours">(Our Customer Support is active from 9 AM to 6 PM.)</div>
        </div>

        <div className="address-section">
          <h2>Physical Address:</h2>
          <div className="address-card">
            <div className="address-icon"><i className="fa-solid fa-location-dot"></i></div>
            <div className="address-content">
              <h3>Fruitingo Naturals</h3>
              <p>Tamil Nadu, India</p>
            </div>
          </div>
        </div>

        <div className="map-section">
          <div className="map-container">
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2854.872243194455!2d77.44722135846263!3d9.00618593210636!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3b069d66e36bea35%3A0x5e62d6fc377769f5!2sFruitingo!5e0!3m2!1sen!2sin!4v1788277165071!5m2!1sen!2sin"
              width="100%"
              height="450"
              style={{ border: 0, borderRadius: '20px' }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            ></iframe>
          </div>
        </div>

        <div className="contact-form-section">
          <h2>Send Us a Message</h2>
          <p>Our nutrition experts and support team are here to help you choose the best diet plan for your family.</p>
          <form id="contact-form" onSubmit={submit}>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="contact-name">Full Name</label>
                <input type="text" id="contact-name" className="form-input" placeholder="Enter name" required style={inputStyle} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-group">
                <label htmlFor="contact-email">Email Address</label>
                <input type="email" id="contact-email" className="form-input" placeholder="Enter email" required style={inputStyle} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="contact-phone">Phone Number</label>
              <input type="tel" id="contact-phone" className="form-input" placeholder="Enter phone number" required style={inputStyle} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="form-group">
              <label htmlFor="contact-msg">Message</label>
              <textarea id="contact-msg" className="form-input" rows={4} placeholder="How can we help you?" required style={{ ...inputStyle, resize: 'none' }} value={form.msg} onChange={(e) => setForm({ ...form, msg: e.target.value })}></textarea>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '1rem', borderRadius: '12px' }}>
              <i className="fa-solid fa-paper-plane"></i> Send Message
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
