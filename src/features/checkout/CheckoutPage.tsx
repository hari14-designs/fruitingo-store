'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import '@/features/checkout/checkout.css';
import { useSite } from '@/context/SiteContext';

const inputStyle = { color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' } as const;

export default function CheckoutPage() {
  const { cart: cartItems, cartTotal: total, clearCart: clear, showToast } = useSite();
  const router = useRouter();

  const [payment, setPayment] = useState<'upi' | 'card' | 'cod'>('upi');
  const [discount, setDiscount] = useState(1.0);
  const [couponMsg, setCouponMsg] = useState<{ text: string; color: string; show: boolean }>({ text: '', color: '#EF4444', show: false });
  const [couponCode, setCouponCode] = useState('');
  const [orderId, setOrderId] = useState('');
  const [successOpen, setSuccessOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', city: '', pin: '' });
  const [cardRequired, setCardRequired] = useState(false);
  // One idempotency key per checkout attempt — retries of the SAME attempt reuse
  // it so the server can dedupe; a new attempt (after success/cart change) gets a new key.
  const idemKey = useRef<string | null>(null);

  const empty = cartItems.length === 0;
  const subtotal = total;
  const discAmt = discount < 1.0 ? Math.round(subtotal * (1 - discount)) : 0;
  const finalTotal = subtotal - discAmt;

  const applyCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    const pastPurchasedQty = parseInt(localStorage.getItem('fruitingo_lifetime_qty') || '0', 10);
    const currentCartQty = cartItems.reduce((s, i) => s + i.qty, 0);
    const totalEligibleQty = pastPurchasedQty + currentCartQty;
    if (code === 'FRUITINGO10') {
      if (totalEligibleQty >= 5) {
        setDiscount(0.9);
        setCouponMsg({ text: 'Loyalty Coupon applied successfully! 10% Discount credited.', color: 'var(--secondary)', show: true });
      } else {
        setDiscount(1.0);
        setCouponMsg({ text: `Coupon is only for regular customers (5+ items purchased). You need ${5 - totalEligibleQty} more!`, color: '#EF4444', show: true });
      }
    } else {
      setDiscount(1.0);
      setCouponMsg({ text: 'Invalid Coupon Code. Try entering FRUITINGO10', color: '#EF4444', show: true });
    }
  };

  const placeOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (placing || empty) return;
    setPlacing(true);
    if (!idemKey.current) idemKey.current = crypto.randomUUID();
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cartItems.map((i) => ({ id: i.id, qty: i.qty })),
          customer: {
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            address: `${form.address.trim()}, ${form.city.trim()} - ${form.pin.trim()}`,
          },
          paymentMethod: payment,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey: idemKey.current,
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success || !result.order?.orderId) {
        showToast('Order Failed', result.error || 'Could not place your order. Please try again.');
        return;
      }
      // Confirmed by server — update lifetime qty from the saved order, then show success.
      const confirmedQty = (result.order.items || []).reduce((s: number, i: { qty?: number }) => s + (i.qty || 0), 0);
      const pastQty = parseInt(localStorage.getItem('fruitingo_lifetime_qty') || '0', 10);
      localStorage.setItem('fruitingo_lifetime_qty', String(pastQty + confirmedQty));
      setOrderId(result.order.orderId);
      idemKey.current = null; // next checkout attempt gets a fresh key
      setSuccessOpen(true);
    } catch {
      showToast('Order Failed', 'Connection error. Your order was not placed.');
    } finally {
      setPlacing(false);
    }
  };

  const closeSuccess = () => {
    clear();
    router.push('/');
  };

  const selectPayment = (t: 'upi' | 'card' | 'cod') => {
    setPayment(t);
    setCardRequired(t === 'card');
  };

  return (
    <div className="checkout-container">
      <div id="checkout-empty" className="empty-checkout-message" style={{ display: empty ? 'block' : 'none' }}>
        <i className="fa-solid fa-cart-flatbed-suitcase"></i>
        <h2 style={{ fontSize: '1.75rem', color: 'var(--chocolate)', marginBottom: '1rem', fontWeight: 800 }}>Your Cart is Empty</h2>
        <p style={{ color: 'var(--gray-muted)', marginBottom: '2rem' }}>Please add Fruitingo banana powder products to your cart before proceeding to checkout.</p>
        <a href="/#shop" className="btn btn-primary">Browse Products</a>
      </div>

      <div id="checkout-content" className="checkout-grid" style={{ display: empty ? 'none' : 'grid' }}>
        <div className="checkout-card">
          <h2>Shipping &amp; Payment Details</h2>
          <form id="checkout-form" onSubmit={placeOrder}>
            <div style={{ marginBottom: '2.5rem' }}>
              <h3 style={{ fontSize: '1.15rem', color: 'var(--chocolate)', fontWeight: 700, marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>1. Shipping Address</h3>
              <div className="form-group">
                <label htmlFor="ship-name">Full Name</label>
                <input type="text" id="ship-name" className="form-input" placeholder="Enter first and last name" required style={inputStyle} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="ship-email">Email Address</label>
                  <input type="email" id="ship-email" className="form-input" placeholder="e.g. mom@example.com" required style={inputStyle} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="ship-phone">Phone Number</label>
                  <input type="tel" id="ship-phone" className="form-input" placeholder="10-digit mobile number" required pattern="[0-9]{10}" style={inputStyle} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="ship-address">Street Address</label>
                <input type="text" id="ship-address" className="form-input" placeholder="House/Flat No, Apartment, Street name" required style={inputStyle} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="ship-city">City</label>
                  <input type="text" id="ship-city" className="form-input" placeholder="Enter City" required style={inputStyle} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="ship-pin">PIN Code (Zip)</label>
                  <input type="text" id="ship-pin" className="form-input" placeholder="6-digit PIN code" required pattern="[0-9]{6}" style={inputStyle} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} />
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: '1.15rem', color: 'var(--chocolate)', fontWeight: 700, marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>2. Choose Payment Mode</h3>
              <div className="payment-options">
                <div className={`payment-option-card${payment === 'upi' ? ' active' : ''}`} data-type="upi" onClick={() => selectPayment('upi')}>
                  <i className="fa-solid fa-qrcode"></i> UPI / GPay / PhonePe
                </div>
                <div className={`payment-option-card${payment === 'card' ? ' active' : ''}`} data-type="card" onClick={() => selectPayment('card')}>
                  <i className="fa-solid fa-credit-card"></i> Credit/Debit Card
                </div>
                <div className={`payment-option-card${payment === 'cod' ? ' active' : ''}`} data-type="cod" onClick={() => selectPayment('cod')}>
                  <i className="fa-solid fa-hand-holding-dollar"></i> Cash on Delivery (COD)
                </div>
              </div>

              <div id="payment-upi" className={`payment-details${payment === 'upi' ? ' active' : ''}`}>
                <p style={{ fontSize: '0.9rem', color: 'var(--gray-muted)', textAlign: 'center' }}>Scan the QR code below using GPay, PhonePe, Paytm, or any BHIM UPI App to pay securely.</p>
                <div className="upi-qr-wrap">
                  <div className="qr-code"><i className="fa-solid fa-qrcode" style={{ fontSize: '9rem', color: 'var(--chocolate)' }}></i></div>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--secondary)' }}>Payee: FRUITINGOFOODS@okaxis</span>
                </div>
              </div>

              <div id="payment-card" className={`payment-details${payment === 'card' ? ' active' : ''}`}>
                <div className="form-group card-input-wrap">
                  <label htmlFor="card-num">Card Number</label>
                  <input type="text" id="card-num" className="form-input" placeholder="4532 •••• •••• 8824" pattern="[0-9\s]{16,19}" required={cardRequired} style={inputStyle} />
                </div>
                <div className="form-row">
                  <div className="form-group card-input-wrap">
                    <label htmlFor="card-expiry">Expiry Date</label>
                    <input type="text" id="card-expiry" className="form-input" placeholder="MM/YY" pattern="(0[1-9]|1[0-2])\/[0-9]{2}" required={cardRequired} style={inputStyle} />
                  </div>
                  <div className="form-group card-input-wrap">
                    <label htmlFor="card-cvv">CVV</label>
                    <input type="password" id="card-cvv" className="form-input" placeholder="•••" pattern="[0-9]{3}" required={cardRequired} style={inputStyle} />
                  </div>
                </div>
                <div className="form-group card-input-wrap">
                  <label htmlFor="card-name">Cardholder Name</label>
                  <input type="text" id="card-name" className="form-input" placeholder="Name written on card" required={cardRequired} style={inputStyle} />
                </div>
              </div>

              <div id="payment-cod" className={`payment-details${payment === 'cod' ? ' active' : ''}`}>
                <div style={{ backgroundColor: 'rgba(22, 163, 74, 0.05)', padding: '1.5rem', borderRadius: '12px', border: '1px solid rgba(22, 163, 74, 0.15)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <i className="fa-solid fa-circle-check" style={{ fontSize: '1.5rem', color: 'var(--secondary)' }}></i>
                  <p style={{ fontSize: '0.9rem', color: 'var(--chocolate)', fontWeight: 500, margin: 0 }}>You can pay cash/card to the delivery executive when the package arrives at your doorstep. Safe &amp; contactless.</p>
                </div>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={placing} style={{ width: '100%', padding: '1.1rem', borderRadius: '14px', marginTop: '2.5rem', fontSize: '1.1rem', opacity: placing ? 0.7 : 1, cursor: placing ? 'not-allowed' : 'pointer' }}>
              <i className="fa-solid fa-circle-check"></i> {placing ? 'Placing Order…' : 'Place Secure Order'}
            </button>
          </form>
        </div>

        <div className="order-summary-wrap">
          <h3 style={{ fontSize: '1.25rem', color: 'var(--chocolate)', fontWeight: 800, borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>Order Summary</h3>
          <div className="summary-items-list" id="summary-items">
            {cartItems.map((item) => (
              <div className="summary-item-row" key={item.id}>
                <div>
                  <span className="summary-item-title">{item.name}</span>
                  <span className="summary-item-qty">x {item.qty}</span>
                </div>
                <span className="summary-item-price">₹{item.price * item.qty}</span>
              </div>
            ))}
          </div>
          <div className="order-summary-item"><span>Subtotal</span><span id="summary-subtotal">₹{subtotal}</span></div>
          <div className="order-summary-item"><span>Shipping</span><span style={{ color: 'var(--secondary)', fontWeight: 700 }}>FREE</span></div>
          <div className="order-summary-item" id="summary-discount-row" style={{ display: discount < 1.0 ? 'flex' : 'none', color: 'var(--secondary)' }}>
            <span>Promo Applied (10% Off)</span>
            <span id="summary-discount">-₹{discAmt}</span>
          </div>
          <div className="order-summary-item total"><span>Total Amount</span><span id="summary-total">₹{finalTotal}</span></div>
          <div className="coupon-row">
            <input type="text" id="coupon-code" className="form-input" placeholder="PROMO CODE" style={{ padding: '0.65rem 1rem', background: 'var(--gray-light)', border: '1px solid var(--border-color)', borderRadius: '8px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--chocolate)' }} value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
            <button className="btn btn-secondary" onClick={applyCoupon} style={{ padding: '0.65rem 1.25rem', fontSize: '0.85rem', borderRadius: '8px' }}>Apply</button>
          </div>
          <div id="coupon-message" style={{ fontSize: '0.8rem', marginTop: '0.5rem', display: couponMsg.show ? 'block' : 'none', color: couponMsg.color }}>{couponMsg.text}</div>
        </div>
      </div>

      <div className={`cart-backdrop${successOpen ? ' active' : ''}`} id="success-backdrop"></div>
      <div className={`success-modal${successOpen ? ' active' : ''}`} id="success-modal">
        <div className="success-icon-wrap"><i className="fa-solid fa-circle-check"></i></div>
        <h2>Order Confirmed!</h2>
        <p>Your order <strong id="success-order-id">{orderId || 'FR-98375'}</strong> has been placed successfully. A receipt and confirmation has been sent to your email.</p>
        <div style={{ backgroundColor: 'var(--sand)', borderRadius: '16px', padding: '1.5rem', marginBottom: '2rem', border: '1px solid rgba(69,26,3,0.05)', textAlign: 'left' }}>
          <h4 style={{ fontWeight: 800, color: 'var(--chocolate)', marginBottom: '0.5rem' }}><i className="fa-solid fa-file-pdf" style={{ color: '#EF4444' }}></i> Bonus Healthy Diet Guide</h4>
          <p style={{ fontSize: '0.85rem', color: 'var(--gray-muted)', marginBottom: '1rem' }}>Get started right with our Nendran Banana Porridge &amp; baking recipes PDF guide.</p>
          <a href="javascript:void(0)" onClick={() => window.alert('Downloading Fruitingo Diet & Recipe Guide.pdf ...')} className="btn btn-secondary" style={{ width: '100%', fontSize: '0.85rem', padding: '0.6rem', borderRadius: '8px', justifyContent: 'center' }}>
            <i className="fa-solid fa-download"></i> Download Recipe PDF
          </a>
        </div>
        <button className="btn btn-primary" onClick={closeSuccess} style={{ width: '100%', borderRadius: '12px', padding: '1rem' }}>Continue Shopping</button>
      </div>
    </div>
  );
}
