// Shared helpers ported from main.js / security-utils.js
import type { Review } from './types';

export function escapeHtml(str: unknown): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getRatingStarsHTML(rating: number): string {
  let starsHTML = '';
  const fullStars = Math.floor(rating);
  const hasHalf = rating % 1 >= 0.4;

  for (let i = 1; i <= 5; i++) {
    if (i <= fullStars) {
      starsHTML += '<i class="fa-solid fa-star"></i>';
    } else if (i === fullStars + 1 && hasHalf) {
      starsHTML += '<i class="fa-solid fa-star-half-stroke"></i>';
    } else {
      starsHTML += '<i class="fa-regular fa-star"></i>';
    }
  }
  return starsHTML;
}

export function sortedReviews(reviews: Review[]): Review[] {
  return reviews.slice().sort((a, b) => {
    const pinDiff = Number(!!b.pinned) - Number(!!a.pinned);
    if (pinDiff !== 0) return pinDiff;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

export function getNotificationIcon(type: string): string {
  const icons: Record<string, string> = {
    Offer: '🎉',
    'Order Update': '📦',
    'Product Launch': '🚀',
    'General Announcement': '📢',
    'Delivery Update': '🚚',
  };
  return icons[type] || '🔔';
}

export function formatNotificationTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString();
}

// Secure 6-digit OTP (port of SecurityUtils.generateOTP)
export function generateOTP(): string {
  const otp = new Uint32Array(1);
  window.crypto.getRandomValues(otp);
  return (otp[0] % 900000 + 100000).toString();
}

export function validatePasswordStrength(password: string) {
  return {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(password),
  };
}

export function showBrowserNotification(title: string, body: string) {
  if (typeof window === 'undefined') return;
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: '/images/fruitingo_logo.png',
      badge: '/images/fruitingo_logo.png',
    });
  }
}
