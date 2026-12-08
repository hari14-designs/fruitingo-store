// localStorage keys — identical to the original static site
export const KEYS = {
  products: 'fruitingo_products',
  cart: 'fruitingo_cart',
  customers: 'fruitingo_customers',
  currentCustomer: 'fruitingo_current_customer',
  orders: 'fruitingo_orders',
  lifetimeQty: 'fruitingo_lifetime_qty',
  reviews: 'fruitingo_reviews',
  reviewsV2: 'fruitingo_reviews_v2',
  contactMessages: 'fruitingo_contact_messages',
  notificationHistory: 'fruitingo_notification_history',
  notificationPermission: 'fruitingo_notification_permission',
  adminLoggedIn: 'fruitingo_admin_logged_in',
  adminAuth: 'fruitingo_admin_auth',
  adminSecurity: 'fruitingo_admin_security',
} as const;

export function lsGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function lsSet(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(value));
}

export function lsRemove(key: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(key);
}

// sessionStorage helpers (admin login flag)
export function ssGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(key);
}

export function ssSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(key, value);
}

export function ssRemove(key: string): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(key);
}
