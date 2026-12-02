'use client';

import { Fragment, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import '@/features/customer/account/account.css';
import { useSite } from '@/context/SiteContext';
import type { Address, Order, WishlistItem } from '@/lib/types';

type Section = 'dashboard' | 'orders' | 'wishlist' | 'addresses' | 'notifications' | 'details' | 'password';

const SECTIONS: { key: Section; label: string; icon: string }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'fa-gauge' },
  { key: 'orders', label: 'My Orders', icon: 'fa-box' },
  { key: 'wishlist', label: 'Wishlist', icon: 'fa-heart' },
  { key: 'addresses', label: 'Saved Addresses', icon: 'fa-location-dot' },
  { key: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { key: 'details', label: 'Account Details', icon: 'fa-user' },
  { key: 'password', label: 'Change Password', icon: 'fa-lock' },
];

export default function AccountPage() {
  const { currentCustomer, ready, authChecked, syncCustomer, showToast, handleLogout, addToCart } = useSite();
  const router = useRouter();
  const [section, setSection] = useState<Section>('dashboard');
  const [addrForm, setAddrForm] = useState({ name: '', phone: '', street: '', city: '', district: '', state: '', pincode: '' });
  const [addrOpen, setAddrOpen] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [serverAddresses, setServerAddresses] = useState<Address[] | null>(null);
  const [serverOrders, setServerOrders] = useState<Order[] | null>(null);
  const [serverWishlist, setServerWishlist] = useState<WishlistItem[] | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [details, setDetails] = useState({ displayName: '', email: '', gender: '', dob: '', firstName: '', lastName: '' });
  const [pw, setPw] = useState({ current: '', newPass: '', confirm: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (ready && authChecked && !currentCustomer) router.replace('/');
  }, [ready, authChecked, currentCustomer, router]);

  useEffect(() => {
    if (currentCustomer) {
      setDetails({
        displayName: currentCustomer.displayName || '',
        email: currentCustomer.email || '',
        gender: currentCustomer.gender || '',
        dob: currentCustomer.dob || '',
        firstName: currentCustomer.firstName || '',
        lastName: currentCustomer.lastName || '',
      });
      // Fetch authoritative addresses; localStorage copy is display fallback
      fetch('/api/account/addresses')
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.success && Array.isArray(res.addresses)) {
            setServerAddresses(res.addresses);
            syncCustomer({ ...currentCustomer, addresses: res.addresses });
          }
        })
        .catch(() => {});
      // Fetch authoritative orders; localStorage copy is display fallback
      fetch('/api/orders?scope=mine')
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.success && Array.isArray(res.orders)) {
            setServerOrders(res.orders);
            syncCustomer({ ...currentCustomer, orders: res.orders });
          }
        })
        .catch(() => {});
      // Fetch authoritative wishlist; localStorage copy is display fallback
      fetch('/api/account/wishlist')
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.success && Array.isArray(res.wishlist)) {
            setServerWishlist(res.wishlist);
            syncCustomer({ ...currentCustomer, wishlist: res.wishlist });
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCustomer?.customerId]);

  if (!ready || !authChecked || !currentCustomer) {
    return <div className="account-container"><div className="account-header"><h1>My Account</h1></div></div>;
  }

  const c = currentCustomer;
  const orders = serverOrders ?? c.orders ?? [];
  const wishlist = serverWishlist ?? c.wishlist ?? [];
  const addresses: Address[] = serverAddresses ?? c.addresses ?? [];
  const notifications = c.notifications || [];

  const persistAddresses = (list: Address[]) => {
    setServerAddresses(list);
    syncCustomer({ ...c, addresses: list });
  };

  const saveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...addrForm };
    try {
      const res = await fetch(editingAddrId ? `/api/account/addresses/${editingAddrId}` : '/api/account/addresses', {
        method: editingAddrId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Failed to save address. Please try again.');
        return;
      }
      const saved: Address = result.address;
      const list = editingAddrId
        ? addresses.map((a) => (a.id === editingAddrId ? { ...a, ...saved } : a))
        : [...addresses, saved];
      persistAddresses(list);
      setAddrOpen(false);
      setEditingAddrId(null);
      setAddrForm({ name: '', phone: '', street: '', city: '', district: '', state: '', pincode: '' });
      showToast('Address Saved', 'Your address has been saved successfully');
    } catch {
      showToast('Error', 'Connection error. Address was not saved.');
    }
  };

  const startEditAddress = (addr: Address) => {
    if (!addr.id) return;
    setEditingAddrId(addr.id);
    setAddrForm({ name: addr.name, phone: addr.phone, street: addr.street, city: addr.city, district: addr.district, state: addr.state, pincode: addr.pincode });
    setAddrOpen(true);
  };

  const cancelAddressForm = () => {
    setAddrOpen(false);
    setEditingAddrId(null);
    setAddrForm({ name: '', phone: '', street: '', city: '', district: '', state: '', pincode: '' });
  };

  const setDefaultAddress = async (addr: Address) => {
    if (!addr.id || addr.isDefault) return;
    try {
      const res = await fetch(`/api/account/addresses/${addr.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Failed to set default address.');
        return;
      }
      persistAddresses(addresses.map((a) => ({ ...a, isDefault: a.id === addr.id })));
      showToast('Default Address', 'Default delivery address updated');
    } catch {
      showToast('Error', 'Connection error. Please try again.');
    }
  };

  const deleteAddress = async (addr: Address) => {
    if (!addr.id) return;
    if (!window.confirm('Are you sure you want to delete this address?')) return;
    try {
      const res = await fetch(`/api/account/addresses/${addr.id}`, { method: 'DELETE' });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Failed to delete address.');
        return;
      }
      persistAddresses(addresses.filter((a) => a.id !== addr.id));
      showToast('Address Deleted', 'Your address has been deleted');
    } catch {
      showToast('Error', 'Connection error. Address was not deleted.');
    }
  };

  const removeFromWishlist = async (productId: string) => {
    const list = wishlist.filter((i) => i.id !== productId);
    try {
      const res = await fetch('/api/account/wishlist', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wishlist: list }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Failed to update wishlist.');
        return;
      }
      const saved = Array.isArray(result.wishlist) ? result.wishlist : list;
      setServerWishlist(saved);
      syncCustomer({ ...c, wishlist: saved });
      showToast('Removed from Wishlist', 'Product has been removed from your wishlist');
    } catch {
      showToast('Error', 'Connection error. Wishlist was not updated.');
    }
  };

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/account/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: details.displayName, firstName: details.firstName, lastName: details.lastName, email: details.email, gender: details.gender, dob: details.dob }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Failed to update profile. Please try again.');
        return;
      }
      syncCustomer({ ...c, ...result.customer });
      showToast('Profile Updated', 'Your profile has been updated successfully');
    } catch {
      showToast('Error', 'Connection error. Profile was not saved.');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.newPass.length < 8) {
      showToast('Error', 'Password must be at least 8 characters long');
      return;
    }
    if (pw.newPass !== pw.confirm) {
      showToast('Error', 'New password and confirm password do not match');
      return;
    }
    if (c.hasPassword && !pw.current) {
      showToast('Error', 'Please enter your current password');
      return;
    }
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pw.newPass, ...(pw.current ? { currentPassword: pw.current } : {}) }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        showToast('Error', result.error || 'Failed to update password. Please try again.');
        return;
      }
      setPw({ current: '', newPass: '', confirm: '' });
      showToast('Password Updated', 'Your password has been changed successfully');
    } catch {
      showToast('Error', 'Connection error. Password was not changed.');
    }
  };

  const inputCls = 'account-form-input';

  return (
    <div className="account-container">
      <div className="account-header">
        <h1>My Account</h1>
        <p>Welcome back! Manage your orders, wishlist, and account settings.</p>
      </div>

      <div className="account-layout">
        <div className="account-sidebar">
          <ul className="sidebar-menu">
            {SECTIONS.map((s) => (
              <li className="sidebar-item" key={s.key}>
                <a
                  href="#"
                  className={`sidebar-link${section === s.key ? ' active' : ''}`}
                  onClick={(e) => { e.preventDefault(); setSection(s.key); }}
                >
                  <i className={`fa-solid ${s.icon}`}></i> {s.label}
                </a>
              </li>
            ))}
            <li className="sidebar-item">
              <a href="#" className="sidebar-link" onClick={(e) => { e.preventDefault(); handleLogout(); }}>
                <i className="fa-solid fa-right-from-bracket"></i> Logout
              </a>
            </li>
          </ul>
        </div>

        <div className="account-content">
          {section === 'dashboard' && (
            <div id="section-dashboard" className="account-section active">
              <h2 className="section-title">Dashboard Overview</h2>
              <div className="dashboard-cards">
                <div className="stat-card"><div className="stat-icon"><i className="fa-solid fa-box"></i></div><div className="stat-value" id="stat-orders">{orders.length}</div><div className="stat-label">Total Orders</div></div>
                <div className="stat-card"><div className="stat-icon"><i className="fa-solid fa-heart"></i></div><div className="stat-value" id="stat-wishlist">{wishlist.length}</div><div className="stat-label">Wishlist Items</div></div>
                <div className="stat-card"><div className="stat-icon"><i className="fa-solid fa-location-dot"></i></div><div className="stat-value" id="stat-addresses">{addresses.length}</div><div className="stat-label">Saved Addresses</div></div>
                <div className="stat-card"><div className="stat-icon"><i className="fa-solid fa-star"></i></div><div className="stat-value" id="stat-points">{orders.length * 100}</div><div className="stat-label">Reward Points</div></div>
              </div>
            </div>
          )}

          {section === 'orders' && (
            <div id="section-orders" className="account-section active">
              <h2 className="section-title">My Orders</h2>
              <div className="table-wrap">
                <table className="orders-table">
                  <thead><tr><th>Order ID</th><th>Date</th><th>Product</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody id="orders-table-body">
                    {orders.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No orders yet. Start shopping to see your orders here!</td></tr>
                    ) : (
                      orders.map((o) => (
                        <Fragment key={o.orderId}>
                          <tr>
                            <td style={{ fontWeight: 700, color: 'var(--chocolate)' }}>{o.orderId}</td>
                            <td>{o.date}</td>
                            <td>{o.items.map((i) => i.name).join(', ')}</td>
                            <td style={{ fontWeight: 800, color: 'var(--chocolate)' }}>₹{o.total}</td>
                            <td><span className={`status-badge status-${o.status.toLowerCase().replace(' ', '-')}`}>{o.status}</span></td>
                            <td><button className="btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: 'var(--secondary)', color: 'var(--white)' }} onClick={() => setExpandedOrder(expandedOrder === o.orderId ? null : o.orderId)}>{expandedOrder === o.orderId ? 'Hide' : 'View'}</button></td>
                          </tr>
                          {expandedOrder === o.orderId && (
                            <tr>
                              <td colSpan={6} style={{ background: 'var(--sand)', padding: '1rem 1.5rem' }}>
                                <div style={{ fontSize: '0.9rem', color: 'var(--gray-dark)' }}>
                                  <div style={{ marginBottom: '0.5rem' }}><strong>Payment:</strong> {o.paymentMethod} · <strong>Subtotal:</strong> ₹{o.subtotal}{o.discount ? <> · <strong>Discount:</strong> -₹{o.discount}</> : null} · <strong>Total:</strong> ₹{o.total}</div>
                                  <div style={{ marginBottom: '0.5rem' }}><strong>Deliver to:</strong> {o.customer?.name}, {o.customer?.phone} — {o.customer?.address}</div>
                                  <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
                                    {o.items.map((i, idx) => (
                                      <li key={idx}>{i.name} ({i.weight}) × {i.qty} — ₹{i.price * i.qty}</li>
                                    ))}
                                  </ul>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'wishlist' && (
            <div id="section-wishlist" className="account-section active">
              <h2 className="section-title">My Wishlist</h2>
              <div className="wishlist-grid" id="wishlist-container">
                {wishlist.length === 0 ? (
                  <p style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--gray-muted)', padding: '2rem' }}>Your wishlist is empty. Add products you love!</p>
                ) : (
                  wishlist.map((item) => (
                    <div className="wishlist-item" key={item.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.image} alt={item.name} />
                      <div className="wishlist-name">{item.name}</div>
                      <div className="wishlist-price">₹{item.price}</div>
                      <div className="wishlist-actions">
                        <button className="btn btn-primary" style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem' }} onClick={() => addToCart(item.id, 1, true)}>Add to Cart</button>
                        <button className="btn" onClick={() => removeFromWishlist(item.id)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#EF4444', padding: '0.5rem', fontSize: '0.85rem' }}>Remove</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'addresses' && (
            <div id="section-addresses" className="account-section active">
              <h2 className="section-title">Saved Addresses</h2>
              <button className="btn btn-primary" onClick={() => { setEditingAddrId(null); setAddrForm({ name: '', phone: '', street: '', city: '', district: '', state: '', pincode: '' }); setAddrOpen(true); }} style={{ marginBottom: '2rem' }}>
                <i className="fa-solid fa-plus"></i> Add New Address
              </button>
              {addrOpen && (
                <div id="address-form-container" style={{ display: 'block', background: 'var(--sand)', padding: '2rem', borderRadius: '16px', marginBottom: '2rem' }}>
                  <h3 style={{ color: 'var(--chocolate)', marginBottom: '1.5rem' }}>{editingAddrId ? 'Edit Address' : 'Add New Address'}</h3>
                  <form onSubmit={saveAddress}>
                    <div className="form-grid">
                      <div className="account-form-group"><label>Full Name</label><input type="text" className={inputCls} required value={addrForm.name} onChange={(e) => setAddrForm({ ...addrForm, name: e.target.value })} /></div>
                      <div className="account-form-group"><label>Phone Number</label><input type="tel" className={inputCls} required value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} /></div>
                    </div>
                    <div className="account-form-group"><label>Street Address</label><input type="text" className={inputCls} required value={addrForm.street} onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })} /></div>
                    <div className="form-grid">
                      <div className="account-form-group"><label>City</label><input type="text" className={inputCls} required value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} /></div>
                      <div className="account-form-group"><label>District</label><input type="text" className={inputCls} required value={addrForm.district} onChange={(e) => setAddrForm({ ...addrForm, district: e.target.value })} /></div>
                    </div>
                    <div className="form-grid">
                      <div className="account-form-group"><label>State</label><input type="text" className={inputCls} required value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} /></div>
                      <div className="account-form-group"><label>Pincode</label><input type="text" className={inputCls} required value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })} /></div>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem' }}>
                      <button type="submit" className="btn btn-primary">{editingAddrId ? 'Update Address' : 'Save Address'}</button>
                      <button type="button" className="btn" onClick={cancelAddressForm} style={{ background: 'var(--gray-light)', color: 'var(--chocolate)' }}>Cancel</button>
                    </div>
                  </form>
                </div>
              )}
              <div id="addresses-container">
                {addresses.length === 0 ? (
                  <p style={{ textAlign: 'center', color: 'var(--gray-muted)' }}>No saved addresses yet.</p>
                ) : (
                  addresses.map((addr) => (
                    <div key={addr.id || addr.name} style={{ background: 'var(--sand)', padding: '1.5rem', borderRadius: '12px', marginBottom: '1rem', border: '1px solid var(--border-color)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h4 style={{ color: 'var(--chocolate)', margin: 0 }}>
                          {addr.name}
                          {addr.isDefault && <span className="stats-badge" style={{ marginLeft: '0.75rem', backgroundColor: 'rgba(212, 175, 55, 0.18)', color: 'var(--chocolate)' }}>Default</span>}
                        </h4>
                        <div>
                          {!addr.isDefault && addr.id && (
                            <button onClick={() => setDefaultAddress(addr)} style={{ background: 'transparent', border: 'none', color: 'var(--secondary)', cursor: 'pointer', marginRight: '0.5rem', fontSize: '0.85rem' }} title="Set as default"><i className="fa-solid fa-star"></i></button>
                          )}
                          <button onClick={() => startEditAddress(addr)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', marginRight: '0.5rem' }} title="Edit"><i className="fa-solid fa-pen"></i></button>
                          <button onClick={() => deleteAddress(addr)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer' }} title="Delete"><i className="fa-solid fa-trash"></i></button>
                        </div>
                      </div>
                      <p style={{ color: 'var(--gray-dark)', marginBottom: '0.5rem' }}>{addr.phone}</p>
                      <p style={{ color: 'var(--gray-dark)', marginBottom: '0.5rem' }}>{addr.street}, {addr.city}, {addr.district}, {addr.state} - {addr.pincode}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'notifications' && (
            <div id="section-notifications" className="account-section active">
              <h2 className="section-title">Notifications</h2>
              <div id="notifications-container">
                {notifications.length === 0 ? (
                  <p style={{ textAlign: 'center', color: 'var(--gray-muted)' }}>No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className={`notification-item${n.read ? '' : ' unread'}`}>
                      <div className="notification-header">
                        <span className="notification-title">{n.title}</span>
                        <span className="notification-date">{n.createdAt}</span>
                      </div>
                      <div className="notification-message">{n.message}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'details' && (
            <div id="section-details" className="account-section active">
              <h2 className="section-title">Account Details</h2>
              <form onSubmit={saveDetails}>
                <div className="form-grid">
                  <div className="account-form-group"><label>Customer ID</label><input type="text" className={inputCls} readOnly value={c.customerId} /></div>
                  <div className="account-form-group"><label>User ID</label><input type="text" className={inputCls} readOnly value={c.userId} /></div>
                </div>
                <div className="form-grid">
                  <div className="account-form-group"><label>Mobile Number</label><input type="tel" className={inputCls} readOnly value={c.mobile} /></div>
                  <div className="account-form-group"><label>Joined Date</label><input type="text" className={inputCls} readOnly value={c.joinedDate} /></div>
                </div>
                <div className="account-form-group"><label>First Name</label><input type="text" className={inputCls} value={details.firstName} onChange={(e) => setDetails({ ...details, firstName: e.target.value })} /></div>
                <div className="account-form-group"><label>Last Name</label><input type="text" className={inputCls} value={details.lastName} onChange={(e) => setDetails({ ...details, lastName: e.target.value })} /></div>
                <div className="account-form-group"><label>Display Name</label><input type="text" className={inputCls} required value={details.displayName} onChange={(e) => setDetails({ ...details, displayName: e.target.value })} /></div>
                <div className="account-form-group"><label>Email</label><input type="email" className={inputCls} value={details.email} onChange={(e) => setDetails({ ...details, email: e.target.value })} /></div>
                <div className="form-grid">
                  <div className="account-form-group">
                    <label>Gender</label>
                    <select className={inputCls} value={details.gender} onChange={(e) => setDetails({ ...details, gender: e.target.value })}>
                      <option value="">Select Gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="account-form-group"><label>Date of Birth</label><input type="date" className={inputCls} value={details.dob} onChange={(e) => setDetails({ ...details, dob: e.target.value })} /></div>
                </div>
                <button type="submit" className="btn btn-primary" style={{ marginTop: '1rem' }}><i className="fa-solid fa-save"></i> Save Changes</button>
              </form>
            </div>
          )}

          {section === 'password' && (
            <div id="section-password" className="account-section active">
              <h2 className="section-title">Change Password</h2>
              <form onSubmit={changePassword}>
                {c.hasPassword && (
                  <div className="account-form-group"><label>Current Password</label><input type="password" className={inputCls} required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
                )}
                <div className="account-form-group"><label>New Password</label><input type="password" className={inputCls} required value={pw.newPass} onChange={(e) => setPw({ ...pw, newPass: e.target.value })} /></div>
                <div className="account-form-group"><label>Confirm New Password</label><input type="password" className={inputCls} required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></div>
                <button type="submit" className="btn btn-primary"><i className="fa-solid fa-lock"></i> Update Password</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
