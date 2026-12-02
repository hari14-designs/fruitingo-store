'use client';

import { useState } from 'react';
import { escapeHtml, getRatingStarsHTML, sortedReviews } from '@/lib/utils';
import { useSite } from '@/context/SiteContext';

// Ports renderFeedbacks + submitFeedback + initStarRating from main.js
export default function ReviewsSection() {
  const { reviews, setReviews, ready } = useSite();
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [text, setText] = useState('');

  const list = sortedReviews(reviews);
  const displayRating = hoverRating || rating;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const r = role.trim();
    const t = text.trim();
    if (!n || !r || !t) return;
    const avatar = n.split(' ').map((w) => w[0]).join('').substring(0, 2).toUpperCase();
    const newReview = {
      id: 'fb-' + Date.now(),
      name: n,
      role: r,
      rating,
      text: t,
      avatar,
      pinned: false,
      createdAt: Date.now(),
    };
    setReviews((prev) => [newReview, ...prev]);
    setName('');
    setRole('');
    setText('');
    setRating(5);
    window.alert('Thank you for your feedback!');
  };

  if (!ready) {
    return <div id="dynamic-reviews-grid" className="testimonials-grid"></div>;
  }

  return (
    <>
      <div
        id="dynamic-reviews-grid"
        className="testimonials-grid"
        style={list.length === 0 ? { display: 'block' } : undefined}
      >
        {list.length === 0 ? (
          <p className="reviews-empty">No customer feedback yet. Be the first to share your experience.</p>
        ) : (
          list.map((r) => (
            <div className={`review-card${r.pinned ? ' pinned' : ''}`} key={r.id}>
              {r.pinned ? (
                <span className="review-pin-badge"><i className="fa-solid fa-thumbtack"></i> Pinned</span>
              ) : null}
              <div className="review-stars" dangerouslySetInnerHTML={{ __html: getRatingStarsHTML(r.rating) }} />
              <p className="review-text">&quot;{escapeHtml(r.text)}&quot;</p>
              <div className="review-user">
                <div className="user-avatar">{escapeHtml(r.avatar)}</div>
                <div className="user-details">
                  <h4>{escapeHtml(r.name)}</h4>
                  <p>{escapeHtml(r.role)}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="add-feedback-section" style={{ maxWidth: '600px', margin: '3rem auto 0 auto', background: 'var(--white)', padding: '2rem', borderRadius: '16px' }}>
        <h3 style={{ color: 'var(--chocolate)', marginBottom: '1rem', textAlign: 'center', fontSize: '1.5rem' }}>Leave Your Feedback</h3>
        <form id="feedback-form" onSubmit={submit}>
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <input type="text" id="fb-name" className="form-input" placeholder="Your Name" required style={{ width: '100%', border: '1px solid var(--border-color)', background: 'var(--gray-light)', color: 'var(--dark)', padding: '0.8rem', borderRadius: '8px' }} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <input type="text" id="fb-role" className="form-input" placeholder="Role (e.g. Mother, Baker, Customer)" required style={{ width: '100%', border: '1px solid var(--border-color)', background: 'var(--gray-light)', color: 'var(--dark)', padding: '0.8rem', borderRadius: '8px' }} value={role} onChange={(e) => setRole(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label style={{ display: 'block', color: 'var(--dark)', marginBottom: '0.5rem', fontWeight: 600 }}>Rating:</label>
            <div id="star-rating-widget" style={{ display: 'flex', gap: '0.5rem', fontSize: '1.5rem', color: 'var(--gray-muted)', cursor: 'pointer' }}>
              {[1, 2, 3, 4, 5].map((v) => (
                <i
                  key={v}
                  className={v <= displayRating ? 'fa-solid fa-star' : 'fa-regular fa-star'}
                  data-val={v}
                  style={v <= displayRating ? { color: 'var(--primary)' } : undefined}
                  onClick={() => setRating(v)}
                  onMouseEnter={() => setHoverRating(v)}
                  onMouseLeave={() => setHoverRating(0)}
                ></i>
              ))}
            </div>
            <input type="hidden" id="fb-rating" value={rating} readOnly />
          </div>
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <textarea id="fb-text" className="form-input" rows={4} placeholder="Share your experience..." required style={{ width: '100%', border: '1px solid var(--border-color)', background: 'var(--gray-light)', color: 'var(--dark)', padding: '0.8rem', borderRadius: '8px', resize: 'none' }} value={text} onChange={(e) => setText(e.target.value)}></textarea>
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '1rem', borderRadius: '8px', fontWeight: 700 }}>
            <i className="fa-solid fa-paper-plane"></i> Submit Feedback
          </button>
        </form>
      </div>
    </>
  );
}
