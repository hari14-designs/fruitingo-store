'use client';

import Link from 'next/link';
import { useSite } from '@/context/SiteContext';

export default function CartDrawer() {
  const { cart, cartOpen, setCartOpen, cartTotal, updateQuantity, removeFromCart } = useSite();

  return (
    <>
      <div
        className={`cart-backdrop${cartOpen ? ' active' : ''}`}
        onClick={() => setCartOpen(false)}
      ></div>
      <div className={`cart-drawer${cartOpen ? ' active' : ''}`}>
        <div className="cart-header">
          <h3>Your Basket</h3>
          <button className="cart-close-btn" aria-label="Close Basket" onClick={() => setCartOpen(false)}>
            &times;
          </button>
        </div>
        <div className="cart-body">
          {cart.length === 0 ? (
            <div className="cart-empty-message">
              <i className="fa-solid fa-basket-shopping"></i>
              <p>Your basket is empty</p>
              <Link href="/#shop" className="btn btn-primary" style={{ marginTop: '1.5rem', fontSize: '0.9rem' }}>
                Shop Fruitingo
              </Link>
            </div>
          ) : (
            cart.map((item) => (
              <div className="cart-item" key={item.id}>
                <div className="cart-item-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.image} alt={item.name} />
                </div>
                <div className="cart-item-details">
                  <div className="cart-item-title">{item.name}</div>
                  <div className="cart-item-weight">{item.weight}</div>
                  <div className="cart-item-price">₹{item.price}</div>
                  <div className="cart-item-controls">
                    <div className="qty-wrap">
                      <button className="qty-btn" onClick={() => updateQuantity(item.id, -1)}>-</button>
                      <span className="qty-val">{item.qty}</span>
                      <button className="qty-btn" onClick={() => updateQuantity(item.id, 1)}>+</button>
                    </div>
                    <button className="cart-item-remove" onClick={() => removeFromCart(item.id)}>
                      <i className="fa-solid fa-trash-can"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="cart-footer">
          <div className="cart-total-row">
            <span>Total:</span>
            <span id="cart-total-value">₹{cartTotal}</span>
          </div>
          <Link href="/checkout" className="btn btn-primary" style={{ width: '100%', borderRadius: '12px', padding: '1rem' }}>
            <i className="fa-solid fa-basket-shopping"></i> Proceed to Checkout
          </Link>
        </div>
      </div>
    </>
  );
}
