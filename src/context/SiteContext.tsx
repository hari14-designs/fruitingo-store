'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { defaultProducts } from '@/lib/data';
import { fetchProducts } from '@/services/products';
import { KEYS, lsGet, lsRemove, lsSet, ssGet, ssRemove, ssSet } from '@/lib/storage';
import {
  generateOTP,
  showBrowserNotification,
  sortedReviews,
} from '@/lib/utils';
import type {
  AdminAuth,
  AdminSecurity,
  CartItem,
  ContactMessage,
  Customer,
  NotificationRecord,
  Product,
  Review,
} from '@/lib/types';

export interface ToastState {
  title: string;
  message: string;
  visible: boolean;
}

interface SiteContextValue {
  ready: boolean;
  authChecked: boolean;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  cart: CartItem[];
  cartCount: number;
  cartTotal: number;
  cartOpen: boolean;
  setCartOpen: (v: boolean) => void;
  addToCart: (productId: string, quantity?: number, showDrawer?: boolean) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, change: number) => void;
  clearCart: () => void;
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  currentCustomer: Customer | null;
  setCurrentCustomer: (c: Customer | null) => void;
  syncCustomer: (customer: Customer) => void;
  reviews: Review[];
  setReviews: React.Dispatch<React.SetStateAction<Review[]>>;
  contactMessages: ContactMessage[];
  setContactMessages: React.Dispatch<React.SetStateAction<ContactMessage[]>>;
  notificationHistory: NotificationRecord[];
  setNotificationHistory: React.Dispatch<React.SetStateAction<NotificationRecord[]>>;
  loginModalOpen: boolean;
  setLoginModalOpen: (v: boolean) => void;
  loginTab: 'login' | 'register';
  setLoginTab: (t: 'login' | 'register') => void;
  toast: ToastState;
  showToast: (title: string, message: string) => void;
  // auth
  handleLogin: (mobile: string, password?: string) => Promise<void | 'password_required'>;
  handleRegister: (mobile: string, displayName: string) => Promise<void>;
  handleLogout: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  // admin
  adminLoggedIn: boolean;
  setAdminLoggedIn: (v: boolean) => void;
  adminAuth: AdminAuth;
  setAdminAuth: (a: AdminAuth) => void;
  adminSecurity: AdminSecurity;
  setAdminSecurity: (s: AdminSecurity) => void;
  addSecurityActivity: (action: string, status: string) => void;
  sendOtpEmail: (email: string, purpose?: string) => Promise<{ success: boolean; error?: string }>;
  verifyOtpEmail: (email: string, otp: string) => Promise<{ success: boolean; error?: string; attemptsRemaining?: number }>;
  // misc
  scrollToShop: () => void;
}

const SiteContext = createContext<SiteContextValue | null>(null);

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('useSite must be used within SiteProvider');
  return ctx;
}

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [products, setProducts] = useState<Product[]>(defaultProducts);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [currentCustomer, setCurrentCustomerState] = useState<Customer | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [notificationHistory, setNotificationHistory] = useState<NotificationRecord[]>([]);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginTab, setLoginTab] = useState<'login' | 'register'>('login');
  const [toast, setToast] = useState<ToastState>({ title: '', message: '', visible: false });
  const [adminLoggedIn, setAdminLoggedIn] = useState(false);
  const [adminAuth, setAdminAuth] = useState<AdminAuth>({ username: 'admin', password: 'admin123' });
  const [adminSecurity, setAdminSecurity] = useState<AdminSecurity>({ username: 'admin' });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load all localStorage state on mount (client only)
  useEffect(() => {
    const storedProducts = lsGet<Product[] | null>(KEYS.products, null);
    if (!storedProducts || storedProducts.length === 0) {
      lsSet(KEYS.products, defaultProducts);
      setProducts(defaultProducts);
    } else {
      // migrate old asset paths to /images/
      const migrated = storedProducts.map((p) => ({
        ...p,
        image: (p.image || '').replace(/^assets\//, '/images/'),
      }));
      setProducts(migrated);
    }

    setCart(lsGet<CartItem[]>(KEYS.cart, []));
    setCustomers(lsGet<Customer[]>(KEYS.customers, []));
    // currentCustomer is NOT restored from localStorage — only /api/auth/me
    // (server session) may authenticate a customer.

    // reviews v2 migration (same as main.js)
    if (!localStorage.getItem(KEYS.reviewsV2)) {
      localStorage.removeItem(KEYS.reviews);
      localStorage.setItem(KEYS.reviewsV2, '1');
    }
    setReviews(lsGet<Review[]>(KEYS.reviews, []));
    setContactMessages(lsGet<ContactMessage[]>(KEYS.contactMessages, []));
    setNotificationHistory(lsGet<NotificationRecord[]>(KEYS.notificationHistory, []));

    // admin auth/security init (same defaults as AdminHomepage.html)
    const storedAuth = lsGet<AdminAuth | null>(KEYS.adminAuth, null);
    if (storedAuth) setAdminAuth(storedAuth);
    else lsSet(KEYS.adminAuth, { username: 'admin', password: 'admin123' });

    const storedSec = lsGet<AdminSecurity | null>(KEYS.adminSecurity, null);
    if (storedSec) setAdminSecurity(storedSec);
    else {
      const now = new Date();
      const sec: AdminSecurity = {
        username: 'admin',
        adminEmail: 'fruitingonaturals@gmail.com',
        recoveryEmail: 'fruitingonaturals@gmail.com',
        lastEmailUpdated: `${now.toLocaleDateString()}, ${now.toLocaleTimeString()}`,
        otpEnabled: false,
        lastPasswordChanged: null,
        passwordChangeCount: 0,
        passwordResetCount: 0,
        lastSuccessfulLogin: null,
        failedLoginCount: 0,
        loginHistory: [
          { date: now.toLocaleDateString(), time: now.toLocaleTimeString(), action: 'Admin Email Updated', status: 'Success' },
        ],
        otp: { enabled: true, expiry: 300, maxAttempts: 5, maxResend: 3 },
      };
      lsSet(KEYS.adminSecurity, sec);
      setAdminSecurity(sec);
    }

    setAdminLoggedIn(ssGet(KEYS.adminLoggedIn) === 'true');
    setReady(true);
  }, []);

  // Fetch authoritative products from Supabase via API once on mount.
  // localStorage remains the offline cache/fallback if the API is unavailable.
  const productsFetched = useRef(false);
  useEffect(() => {
    if (!ready || productsFetched.current) return;
    productsFetched.current = true;
    fetchProducts().then((res) => {
      if (res.success && res.data) {
        setProducts(res.data);
        lsSet(KEYS.products, res.data);
      }
    });
  }, [ready]);

  // Persist helpers
  useEffect(() => { if (ready) lsSet(KEYS.products, products); }, [products, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.cart, cart); }, [cart, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.customers, customers); }, [customers, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.reviews, reviews); }, [reviews, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.contactMessages, contactMessages); }, [contactMessages, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.notificationHistory, notificationHistory); }, [notificationHistory, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.adminAuth, adminAuth); }, [adminAuth, ready]);
  useEffect(() => { if (ready) lsSet(KEYS.adminSecurity, adminSecurity); }, [adminSecurity, ready]);

  const showToast = useCallback((title: string, message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ title, message, visible: true });
    toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, visible: false })), 3000);
  }, []);

  const setCurrentCustomer = useCallback((c: Customer | null) => {
    setCurrentCustomerState(c);
    if (c) lsSet(KEYS.currentCustomer, c);
    else lsRemove(KEYS.currentCustomer);
  }, []);

  // Keep customers[] in sync when currentCustomer object is mutated
  const syncCustomer = useCallback((customer: Customer) => {
    setCurrentCustomerState(customer);
    lsSet(KEYS.currentCustomer, customer);
    setCustomers((prev) => {
      const idx = prev.findIndex((c) => c.customerId === customer.customerId);
      const next = idx > -1 ? prev.map((c) => (c.customerId === customer.customerId ? customer : c)) : [...prev, customer];
      return next;
    });
  }, []);

  const cartCount = useMemo(() => cart.reduce((t, i) => t + i.qty, 0), [cart]);
  const cartTotal = useMemo(() => cart.reduce((s, i) => s + i.price * i.qty, 0), [cart]);

  const addToCart = useCallback((productId: string, quantity = 1, showDrawer = true) => {
    setCart((prev) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return prev;
      const idx = prev.findIndex((i) => i.id === productId);
      if (idx > -1) {
        const next = prev.slice();
        next[idx] = { ...next[idx], qty: next[idx].qty + quantity };
        return next;
      }
      return [...prev, { id: product.id, name: product.name, price: product.price, weight: product.weight, image: product.image, qty: quantity }];
    });
    if (showDrawer) setCartOpen(true);
  }, [products]);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.id !== productId));
  }, []);

  const updateQuantity = useCallback((productId: string, change: number) => {
    setCart((prev) => {
      const item = prev.find((i) => i.id === productId);
      if (!item) return prev;
      const qty = item.qty + change;
      if (qty <= 0) return prev.filter((i) => i.id !== productId);
      return prev.map((i) => (i.id === productId ? { ...i, qty } : i));
    });
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  // Restore customer session exclusively via the server. A cached
  // localStorage customer is display data only — never proof of auth.
  useEffect(() => {
    if (!ready) return;
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.success && res.customer) {
          const c = res.customer as Customer;
          setCurrentCustomerState(c);
          lsSet(KEYS.currentCustomer, c);
          setCustomers((prev) => (prev.some((x) => x.customerId === c.customerId) ? prev : [...prev, c]));
        } else {
          setCurrentCustomerState(null);
          lsRemove(KEYS.currentCustomer);
        }
      })
      .catch(() => {
        // API unreachable — do not trust cached customer as authenticated
        setCurrentCustomerState(null);
      })
      .finally(() => setAuthChecked(true));
  }, [ready]);

  // Customer auth — server-authoritative via /api/auth/*. No localStorage fallback.
  const handleLogin = useCallback(async (mobile: string, password?: string) => {
    const mobileRegex = /^[6-9]\d{9}$/;
    if (!mobileRegex.test(mobile)) {
      showToast('Error', 'Please enter a valid 10-digit Indian mobile number');
      return;
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, ...(password ? { password } : {}) }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        if (result.code === 'password_required') {
          showToast('Password Required', 'This account has a password. Please enter it to login.');
          return 'password_required' as const;
        }
        showToast('Error', result.error || 'Login failed. Please try again.');
        return;
      }
      const customer = result.customer as Customer;
      setCurrentCustomer(customer);
      setCustomers((prev) => prev.some((c) => c.customerId === customer.customerId)
        ? prev.map((c) => (c.customerId === customer.customerId ? { ...c, ...customer } : c))
        : [...prev, customer]);
      setLoginModalOpen(false);
      showToast('Login Successful', 'Welcome to Fruitingo!');
      window.location.href = '/account';
    } catch {
      showToast('Error', 'Connection error. Please check your internet and try again.');
    }
  }, [showToast, setCurrentCustomer, setLoginModalOpen]);

  const handleRegister = useCallback(async (mobile: string, displayName: string) => {
    const mobileRegex = /^[6-9]\d{9}$/;
    if (!mobileRegex.test(mobile)) {
      showToast('Error', 'Please enter a valid 10-digit Indian mobile number');
      return;
    }
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, displayName }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Registration failed. Please try again.');
        return;
      }
      const customer = result.customer as Customer;
      setCurrentCustomer(customer);
      setCustomers((prev) => [...prev.filter((c) => c.customerId !== customer.customerId), customer]);
      setLoginModalOpen(false);
      showToast('Registration Successful', 'Welcome to Fruitingo!');
      window.location.href = '/account';
    } catch {
      showToast('Error', 'Connection error. Please check your internet and try again.');
    }
  }, [showToast, setCurrentCustomer, setLoginModalOpen]);

  // Fetch authoritative notifications for the signed-in customer and keep the
  // localStorage copy as a display cache only.
  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/account/notifications');
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success || !Array.isArray(result.notifications)) return;
      const notifs = result.notifications as Customer['notifications'];
      setCurrentCustomerState((prev) => {
        if (!prev) return prev;
        const next = { ...prev, notifications: notifs };
        lsSet(KEYS.currentCustomer, next);
        setCustomers((cs) => cs.map((c) => (c.customerId === next.customerId ? next : c)));
        return next;
      });
    } catch {
      // API unavailable — keep cached notifications
    }
  }, []);

  // Reload notifications whenever a different customer session is active.
  const notifCustomerId = currentCustomer?.customerId;
  useEffect(() => {
    if (ready && authChecked && notifCustomerId) refreshNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, authChecked, notifCustomerId]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // still clear local state below
    }
    setCurrentCustomer(null);
    showToast('Logged Out', 'You have been logged out successfully');
    window.location.href = '/';
  }, [showToast, setCurrentCustomer]);

  // Admin auth/security
  const addSecurityActivity = useCallback((action: string, status: string) => {
    setAdminSecurity((prev) => {
      const now = new Date();
      const history = prev.loginHistory ? [...prev.loginHistory] : [];
      history.unshift({ date: now.toLocaleDateString(), time: now.toLocaleTimeString(), action, status });
      return { ...prev, loginHistory: history.slice(0, 50) };
    });
  }, []);

  const sendOtpEmail = useCallback(async (email: string, purpose?: string) => {
    try {
      const res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, action: 'send', ...(purpose ? { purpose } : {}) }),
      });
      const result = await res.json();
      return result.success ? { success: true } : { success: false, error: result.error || 'Failed to send verification code' };
    } catch {
      return { success: false, error: 'Network error. Please try again later.' };
    }
  }, []);

  const verifyOtpEmail = useCallback(async (email: string, otp: string) => {
    try {
      const res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, action: 'verify', otp }),
      });
      const result = await res.json();
      return result.success
        ? { success: true }
        : { success: false, error: result.error || 'Invalid OTP', attemptsRemaining: result.attemptsRemaining };
    } catch {
      return { success: false, error: 'Network error. Please try again later.' };
    }
  }, []);

  const scrollToShop = useCallback(() => {
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const value: SiteContextValue = {
    ready, authChecked, products, setProducts, cart, cartCount, cartTotal, cartOpen, setCartOpen,
    addToCart, removeFromCart, updateQuantity, clearCart,
    customers, setCustomers, currentCustomer, setCurrentCustomer, syncCustomer,
    reviews, setReviews, contactMessages, setContactMessages, notificationHistory, setNotificationHistory,
    loginModalOpen, setLoginModalOpen, loginTab, setLoginTab,
    toast, showToast,
    handleLogin, handleRegister, handleLogout, refreshNotifications,
    adminLoggedIn, setAdminLoggedIn, adminAuth, setAdminAuth, adminSecurity, setAdminSecurity,
    addSecurityActivity, sendOtpEmail, verifyOtpEmail,
    scrollToShop,
  };

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

// Re-export for convenience
export { generateOTP, showBrowserNotification, sortedReviews };
export { ssRemove };
