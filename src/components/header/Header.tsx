'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSite } from '@/context/SiteContext';
import {
  formatNotificationTime,
  generateOTP,
  getNotificationIcon,
} from '@/lib/utils';

export default function Header({ active }: { active?: string }) {
  const {
    currentCustomer,
    handleLogout,
    setLoginModalOpen,
    setCartOpen,
    cartCount,
    setLoginTab,
    customers,
    setCustomers,
    setCurrentCustomer,
    showToast,
    ready,
  } = useSite();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userDropOpen, setUserDropOpen] = useState(false);
  const [notifDropOpen, setNotifDropOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserDropOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifDropOpen(false);
    }
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const unreadCount =
    currentCustomer?.notifications?.filter((n) => !n.read).length ?? 0;
  const hasNotifications = (currentCustomer?.notifications?.length ?? 0) > 0;

  const markAllRead = () => {
    if (!currentCustomer) return;
    const updated = {
      ...currentCustomer,
      notifications: (currentCustomer.notifications || []).map((n) => ({ ...n, read: true })),
    };
    setCustomers((prev) =>
      prev.map((c) => (c.customerId === updated.customerId ? updated : c)),
    );
    setCurrentCustomer(updated);
  };

  const markRead = (id: number) => {
    if (!currentCustomer) return;
    const updated = {
      ...currentCustomer,
      notifications: (currentCustomer.notifications || []).map((n) =>
        n.id === id ? { ...n, read: true } : n,
      ),
    };
    setCustomers((prev) =>
      prev.map((c) => (c.customerId === updated.customerId ? updated : c)),
    );
    setCurrentCustomer(updated);
  };

  const requestNotifPermission = () => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') return;
    if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((permission) => {
        if (permission === 'granted') {
          showToast('Notifications Enabled', '🔔 You will receive browser notifications');
          localStorage.setItem('fruitingo_notification_permission', 'granted');
        } else {
          showToast('Notifications Disabled', 'You can enable notifications in browser settings');
        }
      });
    }
  };

  const toggleNotif = () => {
    setNotifDropOpen((v) => {
      if (!v) requestNotifPermission();
      return !v;
    });
  };

  const openLogin = (tab: 'login' | 'register' = 'login') => {
    setLoginTab(tab);
    setLoginModalOpen(true);
  };

  const isActive = (key: string) => (active === key ? 'active' : '');

  return (
    <header>
      <div className="header-container">
        <button
          className="menu-toggle"
          aria-label="Toggle menu"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <i className="fa-solid fa-bars"></i>
        </button>
        <Link href="/" className="logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/fruitingo_logo.png" alt="Fruitingo Logo" className="nav-logo-img" />
        </Link>

        <nav className={menuOpen ? 'active' : ''}>
          <ul>
            <li><Link href="/" className={isActive('home')}>Home</Link></li>
            <li><Link href="/product" className={isActive('products')}>Products</Link></li>
            <li><Link href="/about" className={isActive('about')}>About</Link></li>
            <li><Link href="/contact" className={isActive('contact')}>Contact</Link></li>
            <li><Link href="/checkout" className={isActive('order')}>Order</Link></li>
          </ul>
        </nav>

        <div className="nav-actions">
          <div id="auth-section">
            {ready && currentCustomer ? (
              <div className="user-dropdown-container" ref={userRef}>
                <button
                  className={`user-dropdown-btn${userDropOpen ? ' active' : ''}`}
                  onClick={() => setUserDropOpen((v) => !v)}
                >
                  <div className="user-avatar">
                    {currentCustomer.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="user-info">
                    <span className="user-greeting">
                      👤 HI, {currentCustomer.displayName.toUpperCase()} ▼
                    </span>
                  </div>
                  <i className="fa-solid fa-chevron-down user-dropdown-arrow"></i>
                </button>
                <div className={`user-dropdown-menu${userDropOpen ? ' active' : ''}`} id="user-dropdown-menu">
                  <Link href="/account" className="user-dropdown-item">
                    <i className="fa-solid fa-user"></i> My Account
                  </Link>
                  <Link href="/account#orders" className="user-dropdown-item">
                    <i className="fa-solid fa-box"></i> My Orders
                  </Link>
                  <div className="user-dropdown-divider"></div>
                  <a
                    href="#"
                    className="user-dropdown-item logout"
                    onClick={(e) => {
                      e.preventDefault();
                      handleLogout();
                    }}
                  >
                    <i className="fa-solid fa-right-from-bracket"></i> Logout
                  </a>
                </div>
              </div>
            ) : (
              <button
                className="btn"
                onClick={() => openLogin()}
                style={{ padding: '0.5rem 1.25rem', fontSize: '0.85rem', borderRadius: '30px', background: 'var(--secondary)', color: 'var(--white)' }}
              >
                LOGIN / REGISTER
              </button>
            )}
          </div>

          {ready && hasNotifications && (
            <div className="notification-bell-container" id="notification-bell" ref={notifRef}>
              <button
                className={`notification-bell-btn${notifDropOpen ? ' active' : ''}`}
                onClick={toggleNotif}
              >
                <i className="fa-solid fa-bell"></i>
                <span className={`notification-badge${unreadCount > 0 ? ' show' : ''}`} id="notification-count">
                  {unreadCount}
                </span>
              </button>
              <div className={`notification-dropdown${notifDropOpen ? ' active' : ''}`} id="notification-dropdown">
                <div className="notification-dropdown-header">
                  <h4>🔔 Fruitingo Notifications</h4>
                  <button className="mark-all-read-btn" onClick={markAllRead}>
                    Mark All as Read
                  </button>
                </div>
                <div id="notification-list">
                  {(currentCustomer?.notifications || []).length === 0 ? (
                    <div className="notification-empty">
                      <i className="fa-solid fa-bell"></i>
                      <p>No notifications yet</p>
                    </div>
                  ) : (
                    (currentCustomer?.notifications || []).map((notif) => (
                      <div
                        key={notif.id}
                        className={`notification-item${notif.read ? '' : ' unread'}`}
                        onClick={() => markRead(notif.id)}
                      >
                        <div className="notification-item-header">
                          <span className="notification-title">
                            {getNotificationIcon(notif.type)} {notif.title}
                          </span>
                          <span className="notification-time">
                            {formatNotificationTime(notif.createdAt)}
                          </span>
                        </div>
                        <div className="notification-message">{notif.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          <button
            className="cart-icon-btn"
            aria-label="Shopping Cart"
            onClick={() => setCartOpen(true)}
          >
            <i className="fa-solid fa-basket-shopping"></i>
            <span className="cart-badge" style={cartCount === 0 ? { display: 'none' } : { display: 'flex' }}>
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
