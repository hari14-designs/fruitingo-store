'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSite } from '@/context/SiteContext';
import { escapeHtml, getRatingStarsHTML, sortedReviews } from '@/lib/utils';
import type { ContactMessage, Customer, NotificationRecord, Order, Product, Review } from '@/lib/types';
import { DEFAULT_PRODUCT_IMAGE } from '@/lib/data';
import { createProduct, deleteProduct as apiDeleteProduct, updateProduct } from '@/services/products';

type Tab = 'products' | 'orders' | 'feedback' | 'contact' | 'customers' | 'notifications' | 'security';

const TABS: { key: Tab; label: string; icon: string; panelDisplay: string }[] = [
  { key: 'products', label: 'Products', icon: 'fa-box', panelDisplay: 'grid' },
  { key: 'orders', label: 'Orders', icon: 'fa-receipt', panelDisplay: 'block' },
  { key: 'feedback', label: 'Feedback', icon: 'fa-comments', panelDisplay: 'block' },
  { key: 'contact', label: 'Contact Messages', icon: 'fa-envelope', panelDisplay: 'block' },
  { key: 'customers', label: 'Registered Customers', icon: 'fa-users', panelDisplay: 'block' },
  { key: 'notifications', label: 'Notification Center', icon: 'fa-bell', panelDisplay: 'block' },
  { key: 'security', label: 'Security Settings', icon: 'fa-shield', panelDisplay: 'block' },
];

const ORDER_STATUSES = ['Pending Payment', 'Paid (UPI)', 'Paid (Card)', 'Pending (COD)', 'Shipped', 'Completed', 'Cancelled'];
const NOTIF_TYPES = ['Offer', 'Order Update', 'Product Launch', 'General Announcement', 'Delivery Update'];

function getStockBadge(status?: string) {
  switch (status) {
    case 'in-stock': return <span className="stock-badge in-stock">🟢 In Stock</span>;
    case 'low-stock': return <span className="stock-badge low-stock">🟡 Low Stock</span>;
    case 'out-of-stock': return <span className="stock-badge out-of-stock">🔴 Out of Stock</span>;
    default: return <span className="stock-badge in-stock">🟢 In Stock</span>;
  }
}

// ---------------- Products Tab ----------------
function ProductsTab() {
  const { products, setProducts, showToast, addSecurityActivity } = useSite();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Product>>({});
  const [imgPreview, setImgPreview] = useState<string>('');
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // add form state
  const emptyForm = {
    name: '', price: '', strikePrice: '', weight: '', desc: '', nutrition: '', image: null as File | null,
    calories: '', protein: '', carbs: '', fibre: '', potassium: '', iron: '', calcium: '', fat: '',
    ingredients: '', storage: '', benefits: '', rating: '', reviews: '', stockStatus: 'in-stock',
  };
  const [form, setForm] = useState(emptyForm);

  const startEdit = (p: Product) => {
    setEditingId(p.id);
    setDraft({ ...p });
    setImgPreview('');
  };

  const cancelEdit = (p: Product) => {
    setEditingId(null);
    setDraft({});
    setImgPreview('');
    const input = fileRefs.current[p.id];
    if (input) input.value = '';
  };

  const saveEdit = async (p: Product) => {
    if (!draft.name || !draft.weight || !draft.price) {
      window.alert('Please fill in all required fields (Name, Weight, Price).');
      return;
    }
    const img = imgPreview || draft.image;
    const updated: Product = { ...p, ...draft, image: img || p.image };
    const res = await updateProduct(p.id, updated);
    if (!res.success) {
      showToast('Error', res.error || 'Failed to update product on server.');
      return;
    }
    setProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    showToast('success', 'Product updated successfully!');
    setEditingId(null);
    setDraft({});
    setImgPreview('');
  };

  const deleteProduct = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    const res = await apiDeleteProduct(id);
    if (!res.success) {
      showToast('Error', res.error || 'Failed to delete product on server.');
      return;
    }
    setProducts((prev) => prev.filter((p) => p.id !== id));
    // also remove from cart
    const cartRaw = localStorage.getItem('fruitingo_cart');
    if (cartRaw) {
      const cart = JSON.parse(cartRaw).filter((i: { id: string }) => i.id !== id);
      localStorage.setItem('fruitingo_cart', JSON.stringify(cart));
      window.dispatchEvent(new Event('storage'));
    }
    addSecurityActivity('Product Deleted', 'Success');
  };

  const onFile = (id: string, file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => setImgPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const submitAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const { name, price, weight } = form;
    if (!name.trim() || !price || !weight.trim()) {
      window.alert('Please fill in all required fields (Name, Price, Weight).');
      return;
    }
    const save = async (imgDataUrl: string | null) => {
      const num = (v: string) => (v ? parseFloat(v) : null);
      const newProduct: Product = {
        id: 'fruitingo-' + Date.now(),
        name: name.trim(),
        price: parseInt(price, 10),
        strikePrice: form.strikePrice ? parseInt(form.strikePrice, 10) : null,
        weight: weight.trim(),
        desc: form.desc.trim() || '100% pure organic Nendran banana powder.',
        nutrition: form.nutrition.trim() || '',
        image: imgDataUrl || DEFAULT_PRODUCT_IMAGE,
        rating: parseFloat(form.rating) || 5.0,
        reviewsCount: parseInt(form.reviews, 10) || 1,
        stockStatus: form.stockStatus,
        stockQuantity: 50,
        nutritionDetails: {
          calories: num(form.calories), protein: num(form.protein), carbohydrates: num(form.carbs),
          dietaryFibre: num(form.fibre), potassium: num(form.potassium), iron: num(form.iron),
          calcium: num(form.calcium), fat: num(form.fat),
        },
        ingredients: form.ingredients.trim() || '',
        storageInstructions: form.storage.trim() || '',
        healthBenefits: form.benefits.trim() ? form.benefits.split(',').map((b) => b.trim()) : [],
      };
      const res = await createProduct(newProduct);
      if (!res.success) {
        showToast('Error', res.error || 'Failed to add product on server.');
        return;
      }
      setProducts((prev) => [...prev, res.data || newProduct]);
      setForm(emptyForm);
      showToast('success', 'Product added successfully!');
      addSecurityActivity('Product Added', 'Success');
    };
    if (form.image) {
      const reader = new FileReader();
      reader.onload = (evt) => { void save(evt.target?.result as string); };
      reader.readAsDataURL(form.image);
    } else {
      void save(null);
    }
  };

  const fi = { color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' } as const;

  return (
    <div className="admin-grid-full">
      <div className="admin-card">
        <h2><i className="fa-solid fa-circle-plus" style={{ color: 'var(--secondary)' }}></i> Add New Product</h2>
        <form id="admin-add-form" onSubmit={submitAdd}>
          <div className="form-group">
            <label htmlFor="new-prod-name">Product / Package Name</label>
            <input type="text" id="new-prod-name" className="form-input" placeholder="e.g. Fruitingo Gold Pack (750g)" required style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="new-prod-price">Sale Price (₹ INR)</label>
              <input type="number" id="new-prod-price" className="form-input" placeholder="Sale Price e.g. 599" min={1} required style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div className="form-group">
              <label htmlFor="new-prod-strike-price">Original/Strike Price (₹ INR)</label>
              <input type="number" id="new-prod-strike-price" className="form-input" placeholder="MRP e.g. 899" min={1} style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.strikePrice} onChange={(e) => setForm({ ...form, strikePrice: e.target.value })} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="new-prod-weight">Weight Description</label>
              <input type="text" id="new-prod-weight" className="form-input" placeholder="e.g. 750g" required style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
            </div>
            <div className="form-group">
              <label htmlFor="new-prod-image">Upload Product Image</label>
              <input type="file" id="new-prod-image" accept="image/*" className="form-input" style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', padding: '0.6rem' }} onChange={(e) => setForm({ ...form, image: e.target.files?.[0] || null })} />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="new-prod-desc">Product Description</label>
            <textarea id="new-prod-desc" className="form-input" rows={3} placeholder="Brief details about the packaging, usage etc." style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', resize: 'none' }} value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })}></textarea>
          </div>
          <div className="form-group">
            <label htmlFor="new-prod-nutrition">Manual Nutritional Details</label>
            <textarea id="new-prod-nutrition" className="form-input" rows={3} placeholder="e.g. Rich in Potassium, 0g Trans Fat, High Fiber" style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', resize: 'none' }} value={form.nutrition} onChange={(e) => setForm({ ...form, nutrition: e.target.value })}></textarea>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="new-prod-calories">Calories (kcal)</label><input type="number" id="new-prod-calories" className="form-input" placeholder="e.g. 357" style={fi} value={form.calories} onChange={(e) => setForm({ ...form, calories: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="new-prod-protein">Protein (g)</label><input type="number" id="new-prod-protein" className="form-input" placeholder="e.g. 3.5" style={fi} value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="new-prod-carbs">Carbohydrates (g)</label><input type="number" id="new-prod-carbs" className="form-input" placeholder="e.g. 82" style={fi} value={form.carbs} onChange={(e) => setForm({ ...form, carbs: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="new-prod-fibre">Dietary Fibre (g)</label><input type="number" id="new-prod-fibre" className="form-input" placeholder="e.g. 8.2" style={fi} value={form.fibre} onChange={(e) => setForm({ ...form, fibre: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="new-prod-potassium">Potassium (mg)</label><input type="number" id="new-prod-potassium" className="form-input" placeholder="e.g. 450" style={fi} value={form.potassium} onChange={(e) => setForm({ ...form, potassium: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="new-prod-iron">Iron (mg)</label><input type="number" id="new-prod-iron" className="form-input" placeholder="e.g. 1.2" style={fi} value={form.iron} onChange={(e) => setForm({ ...form, iron: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="new-prod-calcium">Calcium (mg)</label><input type="number" id="new-prod-calcium" className="form-input" placeholder="e.g. 15" style={fi} value={form.calcium} onChange={(e) => setForm({ ...form, calcium: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="new-prod-fat">Fat (g)</label><input type="number" id="new-prod-fat" className="form-input" placeholder="e.g. 0.5" style={fi} value={form.fat} onChange={(e) => setForm({ ...form, fat: e.target.value })} /></div>
          </div>
          <div className="form-group"><label htmlFor="new-prod-ingredients">Ingredients</label><textarea id="new-prod-ingredients" className="form-input" rows={2} placeholder="e.g. 100% Raw Sun-Dried Nendran Banana. No preservatives. No artificial colours. No added sugar." style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', resize: 'none' }} value={form.ingredients} onChange={(e) => setForm({ ...form, ingredients: e.target.value })}></textarea></div>
          <div className="form-group"><label htmlFor="new-prod-storage">Storage Instructions</label><textarea id="new-prod-storage" className="form-input" rows={2} placeholder="e.g. Store in a cool and dry place. Reseal after opening. Keep away from moisture." style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', resize: 'none' }} value={form.storage} onChange={(e) => setForm({ ...form, storage: e.target.value })}></textarea></div>
          <div className="form-group"><label htmlFor="new-prod-benefits">Health Benefits (comma separated)</label><textarea id="new-prod-benefits" className="form-input" rows={2} placeholder="e.g. Rich in Resistant Starch, Supports Gut Health, High Dietary Fibre, Natural Energy Source, Gluten-Free Alternative" style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', resize: 'none' }} value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })}></textarea></div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="new-prod-rating">Rating (0-5)</label><input type="number" id="new-prod-rating" className="form-input" placeholder="e.g. 4.9" min={0} max={5} step={0.1} style={fi} value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="new-prod-reviews">Review Count</label><input type="number" id="new-prod-reviews" className="form-input" placeholder="e.g. 294" min={0} style={fi} value={form.reviews} onChange={(e) => setForm({ ...form, reviews: e.target.value })} /></div>
          </div>
          <div className="form-group">
            <label htmlFor="new-prod-stock-status">Stock Status</label>
            <select id="new-prod-stock-status" className="form-input" style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.stockStatus} onChange={(e) => setForm({ ...form, stockStatus: e.target.value })}>
              <option value="in-stock">🟢 In Stock</option>
              <option value="low-stock">🟡 Low Stock</option>
              <option value="out-of-stock">🔴 Out of Stock</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '1rem', borderRadius: '12px', marginTop: '1rem', justifyContent: 'center' }}>
            <i className="fa-solid fa-save"></i> Save &amp; Publish Product
          </button>
        </form>
      </div>

      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-list-check" style={{ color: 'var(--chocolate)' }}></i> Published Products</span>
          <span className="stats-badge"><strong id="admin-total-products">{products.length}</strong> active</span>
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ textAlign: 'center', width: '100px' }}>Image</th>
                <th style={{ width: '200px' }}>Name</th>
                <th style={{ width: '120px' }}>Weight</th>
                <th style={{ width: '100px' }}>Sale Price</th>
                <th style={{ width: '100px' }}>MRP</th>
                <th style={{ width: '100px' }}>Stock</th>
                <th style={{ width: '120px' }}>Status</th>
                <th style={{ textAlign: 'center', width: '100px' }}>Action</th>
              </tr>
            </thead>
            <tbody id="admin-products-table">
              {products.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No products listed. Fill the form to add a new product.</td></tr>
              ) : (
                products.map((p) => {
                  const isEditing = editingId === p.id;
                  const d = isEditing ? draft : p;
                  return (
                    <tr key={p.id} id={`product-row-${p.id}`} data-product-id={p.id} className={isEditing ? 'product-row-editing' : ''}>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', textAlign: 'center' }}>
                        <div style={{ position: 'relative', display: 'inline-block' }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img id={`product-img-${p.id}`} src={isEditing && imgPreview ? imgPreview : d.image} alt={d.name || ''} style={{ width: '48px', height: '48px', objectFit: 'contain', background: 'var(--sand)', borderRadius: '8px' }} />
                          <input type="file" id={`product-img-input-${p.id}`} accept="image/*" style={{ display: 'none' }} ref={(el) => { fileRefs.current[p.id] = el; }} onChange={(e) => onFile(p.id, e.target.files?.[0] || null)} />
                          {isEditing && (
                            <button onClick={() => fileRefs.current[p.id]?.click()} className="image-upload-btn" style={{ position: 'absolute', bottom: '-5px', right: '-5px', width: '20px', height: '20px', borderRadius: '50%', background: 'var(--primary)', border: 'none', color: 'var(--chocolate)', cursor: 'pointer', display: 'block' }}>
                              <i className="fa-solid fa-camera" style={{ fontSize: '0.7rem' }}></i>
                            </button>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                        <span className="product-display" style={{ display: isEditing ? 'none' : 'inline' }}>{p.name}</span>
                        <input type="text" className="inline-edit-input" value={d.name || ''} style={{ display: isEditing ? 'block' : 'none' }} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                        <span className="product-display" style={{ display: isEditing ? 'none' : 'inline' }}>{p.weight}</span>
                        <input type="text" className="inline-edit-input" value={d.weight || ''} style={{ display: isEditing ? 'block' : 'none' }} onChange={(e) => setDraft({ ...draft, weight: e.target.value })} />
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                        <span className="product-display" style={{ display: isEditing ? 'none' : 'inline', fontWeight: 800, color: 'var(--chocolate)' }}>₹{p.price}</span>
                        <input type="number" className="inline-edit-input" value={d.price ?? ''} style={{ display: isEditing ? 'block' : 'none' }} onChange={(e) => setDraft({ ...draft, price: parseInt(e.target.value, 10) || 0 })} />
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                        <span className="product-display" style={{ display: isEditing ? 'none' : 'inline', color: 'var(--gray-muted)' }}><del>{p.strikePrice ? `₹${p.strikePrice}` : '-'}</del></span>
                        <input type="number" className="inline-edit-input" value={d.strikePrice ?? ''} placeholder="MRP" style={{ display: isEditing ? 'block' : 'none' }} onChange={(e) => setDraft({ ...draft, strikePrice: e.target.value ? parseInt(e.target.value, 10) : null })} />
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                        <span className="product-display" style={{ display: isEditing ? 'none' : 'inline' }}>{p.stockQuantity ?? 0}</span>
                        <input type="number" className="inline-edit-input" value={d.stockQuantity ?? 0} style={{ display: isEditing ? 'block' : 'none' }} onChange={(e) => setDraft({ ...draft, stockQuantity: parseInt(e.target.value, 10) || 0 })} />
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                        <span className="product-display" style={{ display: isEditing ? 'none' : 'inline' }}>{getStockBadge(p.stockStatus)}</span>
                        <select className="inline-edit-select" style={{ display: isEditing ? 'block' : 'none' }} value={d.stockStatus || 'in-stock'} onChange={(e) => setDraft({ ...draft, stockStatus: e.target.value })}>
                          <option value="in-stock">🟢 In Stock</option>
                          <option value="low-stock">🟡 Low Stock</option>
                          <option value="out-of-stock">🔴 Out of Stock</option>
                        </select>
                      </td>
                      <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div id={`product-actions-${p.id}`} className="product-actions" style={{ display: isEditing ? 'none' : 'block' }}>
                          <button onClick={() => startEdit(p)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '1.1rem', padding: '0.5rem', transition: 'var(--transition-fast)' }} title="Edit Product"><i className="fa-solid fa-pen-to-square"></i></button>
                          <button onClick={() => deleteProduct(p.id)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', fontSize: '1.1rem', padding: '0.5rem', transition: 'var(--transition-fast)' }} title="Delete Product"><i className="fa-solid fa-trash-can"></i></button>
                        </div>
                        <div id={`product-edit-actions-${p.id}`} className="inline-edit-actions" style={{ display: isEditing ? 'flex' : 'none', gap: '0.5rem' }}>
                          <button onClick={() => saveEdit(p)} className="inline-save-btn" style={{ background: 'var(--secondary)', color: 'white', border: 'none', borderRadius: '6px', padding: '0.4rem 0.6rem', cursor: 'pointer', fontSize: '0.9rem' }} title="Save"><i className="fa-solid fa-check"></i></button>
                          <button onClick={() => cancelEdit(p)} className="inline-cancel-btn" style={{ background: '#EF4444', color: 'white', border: 'none', borderRadius: '6px', padding: '0.4rem 0.6rem', cursor: 'pointer', fontSize: '0.9rem' }} title="Cancel"><i className="fa-solid fa-times"></i></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Orders Tab ----------------
function OrdersTab() {
  const { showToast } = useSite();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const res = await fetch('/api/orders');
      const result = await res.json().catch(() => null);
      if (res.ok && result?.success && Array.isArray(result.orders)) {
        setOrders(result.orders);
      } else {
        showToast('Error', result?.error || 'Failed to load orders.');
      }
    } catch {
      showToast('Error', 'Connection error. Orders could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const revenue = orders.reduce((s, o) => s + (o.total || 0), 0);

  const updateStatus = async (orderId: string, status: string) => {
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success) {
        showToast('Error', result?.error || 'Failed to update order status.');
        return;
      }
      setOrders((prev) => prev.map((o) => (o.orderId === orderId ? { ...o, status } : o)));
      showToast('success', 'Order status updated');
    } catch {
      showToast('Error', 'Connection error. Status was not updated.');
    }
  };

  const deleteOrder = async (orderId: string) => {
    if (!window.confirm('Are you sure you want to delete this order?')) return;
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success) {
        showToast('Error', result?.error || 'Failed to delete order.');
        return;
      }
      setOrders((prev) => prev.filter((o) => o.orderId !== orderId));
      showToast('success', 'Order deleted');
    } catch {
      showToast('Error', 'Connection error. Order was not deleted.');
    }
  };

  return (
    <div id="tab-orders" style={{ display: 'block' }}>
      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-receipt" style={{ color: 'var(--chocolate)' }}></i> Customer Orders</span>
          <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
            <span className="stats-badge" style={{ backgroundColor: 'rgba(14, 165, 233, 0.1)', color: '#0284c7' }}><strong id="admin-total-orders">{orders.length}</strong> active orders</span>
            <span className="stats-badge" style={{ backgroundColor: 'rgba(22, 163, 74, 0.1)', color: 'var(--secondary)' }}>Total Revenue: <strong id="admin-total-revenue">₹{revenue}</strong></span>
          </div>
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Order ID</th><th>Date</th><th>Customer Info</th><th>Items Ordered</th><th>Total Amount</th><th>Payment Mode</th><th>Status</th><th style={{ textAlign: 'center', width: '80px' }}>Action</th></tr>
            </thead>
            <tbody id="admin-orders-table">
              {loading ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>Loading orders…</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No orders received yet.</td></tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.orderId}>
                    <td style={{ fontWeight: 700, color: 'var(--chocolate)' }}>{o.orderId}</td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--gray-muted)' }}>{o.date}</td>
                    <td>
                      <div className="order-customer-info">
                        <strong>{o.customer?.name}</strong><br />
                        <i className="fa-solid fa-phone" style={{ fontSize: '0.75rem' }}></i> {o.customer?.phone}<br />
                        <i className="fa-solid fa-location-dot" style={{ fontSize: '0.75rem' }}></i> {o.customer?.address}
                      </div>
                    </td>
                    <td>
                      <ul className="order-items-list">
                        {(o.items || []).map((item, i) => <li key={i}>{item.name} ({item.weight}) x {item.qty}</li>)}
                      </ul>
                    </td>
                    <td style={{ fontWeight: 800, color: 'var(--chocolate)' }}>₹{o.total}</td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--gray-dark)' }}>{o.paymentMethod}</td>
                    <td>
                      <select value={o.status} onChange={(e) => updateStatus(o.orderId, e.target.value)} className="form-select" style={{ fontSize: '0.85rem', padding: '0.25rem 0.5rem', width: 'auto', borderRadius: '6px', color: 'var(--chocolate)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', cursor: 'pointer' }}>
                        {ORDER_STATUSES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button onClick={() => deleteOrder(o.orderId)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', fontSize: '1.1rem', padding: '0.5rem', transition: 'var(--transition-fast)' }} title="Delete Order"><i className="fa-solid fa-trash-can"></i></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Feedback Tab ----------------
function FeedbackTab() {
  const { reviews, setReviews, showToast } = useSite();
  const list = sortedReviews(reviews);

  const togglePin = (id: string) => {
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, pinned: !r.pinned } : r)));
  };
  const deleteFeedback = (id: string) => {
    if (!window.confirm('Delete this feedback? This cannot be undone.')) return;
    setReviews((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div id="tab-feedback" style={{ display: 'block' }}>
      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-comments" style={{ color: 'var(--chocolate)' }}></i> Customer Feedback</span>
          <span className="stats-badge"><strong id="admin-total-feedback">{reviews.length}</strong> submitted</span>
        </h2>
        <p style={{ color: 'var(--gray-muted)', margin: '-0.75rem 0 1.5rem' }}>Pin reviews to keep them at the top of the homepage. Delete any entry to remove it from the public feedback section.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Status</th><th>Customer</th><th>Rating</th><th>Feedback</th><th>Submitted</th><th style={{ textAlign: 'center', width: '120px' }}>Action</th></tr></thead>
            <tbody id="admin-feedback-table">
              {list.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No feedback submitted yet.</td></tr>
              ) : (
                list.map((r: Review) => (
                  <tr key={r.id}>
                    <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                      {r.pinned
                        ? <span className="stats-badge" style={{ backgroundColor: 'rgba(212, 175, 55, 0.18)', color: 'var(--chocolate)' }}><i className="fa-solid fa-thumbtack"></i> Pinned</span>
                        : <span style={{ color: 'var(--gray-muted)', fontSize: '0.85rem' }}>—</span>}
                    </td>
                    <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)' }}>
                      <strong style={{ color: 'var(--chocolate)' }}>{escapeHtml(r.name)}</strong><br />
                      <span style={{ fontSize: '0.8rem', color: 'var(--gray-muted)' }}>{escapeHtml(r.role)}</span>
                    </td>
                    <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', color: '#FBBF24', whiteSpace: 'nowrap' }} dangerouslySetInnerHTML={{ __html: getRatingStarsHTML(r.rating) }} />
                    <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', maxWidth: '360px' }}>{escapeHtml(r.text)}</td>
                    <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', fontSize: '0.8rem', color: 'var(--gray-muted)', whiteSpace: 'nowrap' }}>{r.createdAt ? new Date(r.createdAt).toLocaleString() : '—'}</td>
                    <td style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <button onClick={() => togglePin(r.id)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '1.1rem', padding: '0.5rem' }} title={r.pinned ? 'Unpin feedback' : 'Pin feedback'}>
                        <i className={`fa-solid ${r.pinned ? 'fa-thumbtack' : 'fa-map-pin'}`}></i>
                      </button>
                      <button onClick={() => deleteFeedback(r.id)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', fontSize: '1.1rem', padding: '0.5rem' }} title="Delete feedback">
                        <i className="fa-solid fa-trash-can"></i>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Contact Messages Tab ----------------
function ContactTab() {
  const { contactMessages, setContactMessages, showToast } = useSite();
  const list = [...contactMessages].reverse();

  const markRead = (id: string) => setContactMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status: 'Read' } : m)));
  const del = (id: string) => {
    if (!window.confirm('Are you sure you want to delete this message?')) return;
    setContactMessages((prev) => prev.filter((m) => m.id !== id));
  };
  const view = (msg: ContactMessage) => {
    showToast('success', `Name: ${msg.name}\nEmail: ${msg.email}\nPhone: ${msg.phone || 'N/A'}\nMessage: ${msg.message}\nDate: ${msg.date}`);
  };

  return (
    <div id="tab-contact" style={{ display: 'block' }}>
      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-envelope" style={{ color: 'var(--chocolate)' }}></i> Contact Messages</span>
          <span className="stats-badge"><strong id="admin-total-contact">{contactMessages.length}</strong> messages</span>
        </h2>
        <p style={{ color: 'var(--gray-muted)', margin: '-0.75rem 0 1.5rem' }}>View and manage customer inquiries submitted through the contact form.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Message</th><th>Date &amp; Time</th><th>Status</th><th style={{ textAlign: 'center', width: '120px' }}>Action</th></tr></thead>
            <tbody id="admin-contact-table">
              {list.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No contact messages received yet.</td></tr>
              ) : (
                list.map((msg) => (
                  <tr key={msg.id}>
                    <td style={{ fontWeight: 700, color: 'var(--chocolate)' }}>{msg.name}</td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--gray-dark)' }}>{msg.email}</td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--gray-dark)' }}>{msg.phone || 'N/A'}</td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--gray-dark)', maxWidth: '200px' }}>{msg.message.substring(0, 40)}{msg.message.length > 40 ? '...' : ''}</td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--gray-muted)' }}>{msg.date}</td>
                    <td>
                      {msg.status === 'New'
                        ? <span style={{ backgroundColor: 'rgba(22, 163, 74, 0.1)', color: 'var(--secondary)', padding: '0.25rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700 }}>{msg.status}</span>
                        : <span style={{ backgroundColor: 'rgba(107, 114, 128, 0.1)', color: '#6b7280', padding: '0.25rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700 }}>{msg.status}</span>}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button onClick={() => view(msg)} style={{ background: 'transparent', border: 'none', color: 'var(--secondary)', cursor: 'pointer', fontSize: '1rem', padding: '0.5rem', transition: 'var(--transition-fast)' }} title="View Message"><i className="fa-solid fa-eye"></i></button>
                      <button onClick={() => markRead(msg.id)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '1rem', padding: '0.5rem', transition: 'var(--transition-fast)' }} title="Mark as Read"><i className="fa-solid fa-check"></i></button>
                      <button onClick={() => del(msg.id)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', fontSize: '1rem', padding: '0.5rem', transition: 'var(--transition-fast)' }} title="Delete Message"><i className="fa-solid fa-trash-can"></i></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Customers Tab ----------------
function CustomersTab({ onViewCustomer }: { onViewCustomer: (c: Customer) => void }) {
  const { customers, setCustomers, currentCustomer, setCurrentCustomer, showToast } = useSite();
  const [search, setSearch] = useState('');

  const filtered = customers.filter((c) =>
    c.customerId.toLowerCase().includes(search.toLowerCase()) || c.mobile.toLowerCase().includes(search.toLowerCase()),
  );

  const toggleStatus = (customerId: string) => {
    setCustomers((prev) => prev.map((c) => (c.customerId === customerId ? { ...c, status: c.status === 'Active' ? 'Blocked' : 'Active' } : c)));
    setCustomers((prev) => {
      const target = prev.find((c) => c.customerId === customerId);
      if (target && currentCustomer && currentCustomer.customerId === customerId) {
        setCurrentCustomer({ ...currentCustomer, status: target.status });
      }
      return prev;
    });
    showToast('success', `Customer has been ${customers.find((c) => c.customerId === customerId)?.status === 'Active' ? 'blocked' : 'unblocked'} successfully.`);
  };

  const deleteCustomer = (customerId: string) => {
    if (!window.confirm('Are you sure you want to delete this customer? This action cannot be undone.')) return;
    setCustomers((prev) => prev.filter((c) => c.customerId !== customerId));
    if (currentCustomer?.customerId === customerId) setCurrentCustomer(null);
    showToast('success', 'Customer has been deleted successfully.');
  };

  const row = (customer: Customer) => {
    const isActive = customer.status === 'Active';
    return (
      <tr key={customer.customerId}>
        <td style={{ fontWeight: 700, color: 'var(--chocolate)' }}>{customer.customerId}</td>
        <td style={{ fontWeight: 600, color: 'var(--gray-dark)' }}>{customer.userId}</td>
        <td>{customer.mobile}</td>
        <td style={{ fontWeight: 600, color: 'var(--chocolate)' }}>{customer.displayName}</td>
        <td>{customer.joinedDate}</td>
        <td style={{ fontSize: '0.85rem', color: 'var(--gray-muted)' }}>{customer.joinedTime}</td>
        <td>
          <span style={{ background: isActive ? 'rgba(22, 163, 74, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: isActive ? 'var(--secondary)' : '#EF4444', padding: '0.25rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700 }}>{customer.status}</span>
        </td>
        <td style={{ textAlign: 'center' }}>
          <button onClick={() => onViewCustomer(customer)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', marginRight: '0.5rem' }} title="View"><i className="fa-solid fa-eye"></i></button>
          <button onClick={() => toggleStatus(customer.customerId)} style={{ background: 'transparent', border: 'none', color: isActive ? '#EF4444' : 'var(--secondary)', cursor: 'pointer', marginRight: '0.5rem' }} title={isActive ? 'Block' : 'Unblock'}>
            <i className={`fa-solid ${isActive ? 'fa-ban' : 'fa-check'}`}></i>
          </button>
          <button onClick={() => deleteCustomer(customer.customerId)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer' }} title="Delete"><i className="fa-solid fa-trash"></i></button>
        </td>
      </tr>
    );
  };

  return (
    <div id="tab-customers" style={{ display: 'block' }}>
      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-users" style={{ color: 'var(--chocolate)' }}></i> Registered Customers</span>
          <span className="stats-badge"><strong id="admin-total-customers">{customers.length}</strong> customers</span>
        </h2>
        <p style={{ color: 'var(--gray-muted)', margin: '-0.75rem 0 1.5rem' }}>View and manage registered customer accounts.</p>
        <div style={{ marginBottom: '1.5rem' }}>
          <input type="text" id="customer-search" placeholder="Search by Customer ID or Mobile Number" style={{ width: '100%', maxWidth: '400px', padding: '0.75rem 1rem', border: '1px solid var(--border-color)', borderRadius: '12px', background: 'var(--gray-light)', color: 'var(--chocolate)' }} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Customer ID</th><th>User ID</th><th>Mobile Number</th><th>Display Name</th><th>Registration Date</th><th>Registration Time</th><th>Status</th><th style={{ textAlign: 'center', width: '150px' }}>Actions</th></tr></thead>
            <tbody id="admin-customers-table">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>{search ? 'No customers found matching your search.' : 'No registered customers yet.'}</td></tr>
              ) : (
                filtered.slice().reverse().map(row)
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Notifications Tab ----------------
function NotificationsTab() {
  const { customers, setCustomers, currentCustomer, setCurrentCustomer, notificationHistory, setNotificationHistory, showToast } = useSite();
  const [title, setTitle] = useState('');
  const [type, setType] = useState('Offer');
  const [message, setMessage] = useState('');
  const [sendTo, setSendTo] = useState<'all' | 'selected' | 'multiple'>('all');
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [multiChecked, setMultiChecked] = useState<string[]>([]);

  const searchResults = useMemo(() => {
    if (!searchTerm) return [];
    const t = searchTerm.toLowerCase();
    return customers.filter((c) =>
      c.customerId.toLowerCase().includes(t) || c.mobile.toLowerCase().includes(t) || (c.displayName || '').toLowerCase().includes(t),
    );
  }, [searchTerm, customers]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) { showToast('error', 'Please fill in all required fields.'); return; }
    let recipients: string[] = [];
    if (sendTo === 'all') recipients = customers.map((c) => c.customerId);
    else if (selectedRecipients.length > 0) recipients = selectedRecipients;
    else if (multiChecked.length > 0) recipients = multiChecked;
    if (recipients.length === 0) { showToast('error', sendTo === 'all' ? 'No customers available to send notification.' : 'Please select at least one recipient.'); return; }

    const now = new Date();
    const notification: NotificationRecord = {
      id: Date.now(), title: title.trim(), message: message.trim(), type,
      recipients, sentTo: sendTo === 'all' ? 'All Customers' : `${recipients.length} Customer(s)`,
      status: 'Delivered', createdAt: now.toLocaleDateString(), createdTime: now.toLocaleTimeString(),
    };
    setNotificationHistory((prev) => [...prev, notification]);

    setCustomers((prev) => prev.map((c) => {
      if (!recipients.includes(c.customerId)) return c;
      const notifs = c.notifications ? [...c.notifications] : [];
      notifs.unshift({ id: notification.id, title: notification.title, message: notification.message, type, read: false, createdAt: `${notification.createdAt} ${notification.createdTime}` });
      return { ...c, notifications: notifs };
    }));

    if (currentCustomer && recipients.includes(currentCustomer.customerId)) {
      const notifs = currentCustomer.notifications ? [...currentCustomer.notifications] : [];
      notifs.unshift({ id: notification.id, title: notification.title, message: notification.message, type, read: false, createdAt: `${notification.createdAt} ${notification.createdTime}` });
      const updated = { ...currentCustomer, notifications: notifs };
      setCurrentCustomer(updated);
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Fruitingo', { body: `${notification.title} — ${notification.message}`, icon: '/images/fruitingo_logo.png', badge: '/images/fruitingo_logo.png' });
      }
    }

    setTitle(''); setMessage(''); setSelectedRecipients([]); setSelectedCustomer(''); setSearchTerm(''); setMultiChecked([]);
    showToast('success', `Notification sent to ${recipients.length} customer(s).`);
  };

  const resend = (id: number) => {
    const n = notificationHistory.find((x) => x.id === id);
    if (!n) return;
    if (!window.confirm('Are you sure you want to resend this notification?')) return;
    setCustomers((prev) => prev.map((c) => {
      if (!n.recipients.includes(c.customerId)) return c;
      const notifs = c.notifications ? [...c.notifications] : [];
      notifs.unshift({ id: Date.now(), title: n.title, message: n.message, type: n.type, read: false, createdAt: `${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}` });
      return { ...c, notifications: notifs };
    }));
    showToast('success', 'Notification resent successfully.');
  };

  const delHistory = (id: number) => {
    if (!window.confirm('Are you sure you want to delete this notification from history?')) return;
    setNotificationHistory((prev) => prev.filter((n) => n.id !== id));
    showToast('success', 'Notification deleted from history.');
  };

  const typeColors: Record<string, string> = {
    Offer: 'rgba(212, 175, 55, 0.1)', 'Order Update': 'rgba(14, 165, 233, 0.1)', 'Product Launch': 'rgba(168, 85, 247, 0.1)',
    'General Announcement': 'rgba(22, 163, 74, 0.1)', 'Delivery Update': 'rgba(234, 179, 8, 0.1)',
  };

  return (
    <div id="tab-notifications" style={{ display: 'block' }}>
      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-bell" style={{ color: 'var(--chocolate)' }}></i> Notification Center</span>
          <span className="stats-badge"><strong id="admin-total-notifications">{notificationHistory.length}</strong> notifications sent</span>
        </h2>
        <p style={{ color: 'var(--gray-muted)', margin: '-0.75rem 0 1.5rem' }}>Create and send notifications to customers.</p>

        <div style={{ background: 'var(--sand)', padding: '2rem', borderRadius: '16px', marginBottom: '2rem', border: '1px solid var(--border-color)' }}>
          <h3 style={{ color: 'var(--chocolate)', marginBottom: '1.5rem' }}>📝 Create New Notification</h3>
          <form onSubmit={send}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem' }}>Notification Title</label>
                <input type="text" id="notif-title" className="login-input" placeholder="e.g. Festival Offer 🎉" required style={{ width: '100%', padding: '0.85rem 1rem', background: 'var(--gray-light)', border: '1px solid var(--border-color)', borderRadius: '12px', color: 'var(--chocolate)' }} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem' }}>Notification Type</label>
                <select id="notif-type" className="login-input" style={{ width: '100%', padding: '0.85rem 1rem', background: 'var(--gray-light)', border: '1px solid var(--border-color)', borderRadius: '12px', color: 'var(--chocolate)' }} value={type} onChange={(e) => setType(e.target.value)}>
                  {NOTIF_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem' }}>Notification Message</label>
              <textarea id="notif-message" className="login-input" placeholder="e.g. Get Flat 15% OFF on Fruitingo Nendran Banana Flour this weekend." required style={{ width: '100%', padding: '0.85rem 1rem', background: 'var(--gray-light)', border: '1px solid var(--border-color)', borderRadius: '12px', color: 'var(--chocolate)', minHeight: '100px', resize: 'vertical' }} value={message} onChange={(e) => setMessage(e.target.value)}></textarea>
            </div>
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem' }}>Send To</label>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                {([['all', 'All Customers'], ['selected', 'Selected Customer'], ['multiple', 'Multiple Customers']] as const).map(([v, label]) => (
                  <label key={v} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input type="radio" name="send-to" value={v} checked={sendTo === v} onChange={() => { setSendTo(v); setSelectedRecipients([]); setMultiChecked([]); setSelectedCustomer(''); setSearchTerm(''); }} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {sendTo === 'selected' && (
              <div id="recipient-selected" style={{ display: 'block', marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem' }}>Search Customer</label>
                <input type="text" id="customer-search-select" placeholder="Search by Customer ID, Mobile, or Name" style={{ width: '100%', padding: '0.85rem 1rem', background: 'var(--gray-light)', border: '1px solid var(--border-color)', borderRadius: '12px', color: 'var(--chocolate)' }} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                <div id="customer-search-results" style={{ marginTop: '0.5rem', maxHeight: '200px', overflowY: 'auto' }}>
                  {searchResults.map((c) => (
                    <div key={c.customerId} style={{ padding: '0.5rem', borderBottom: '1px solid var(--gray-light)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} onClick={() => { setSelectedRecipients([c.customerId]); setSelectedCustomer(c.displayName); setSearchTerm(''); }}>
                      <div><strong>{c.displayName}</strong><br /><small style={{ color: 'var(--gray-muted)' }}>{c.customerId} | {c.mobile}</small></div>
                      <i className="fa-solid fa-check" style={{ color: 'var(--secondary)' }}></i>
                    </div>
                  ))}
                </div>
                {selectedCustomer && <p style={{ marginTop: '0.5rem', color: 'var(--secondary)', fontWeight: 600 }}>Selected: {selectedCustomer}</p>}
              </div>
            )}

            {sendTo === 'multiple' && (
              <div id="recipient-multiple" style={{ display: 'block', marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem' }}>Select Customers</label>
                <div id="customer-checkbox-list" style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', background: 'var(--white)' }}>
                  {customers.length === 0 ? <p style={{ color: 'var(--gray-muted)' }}>No customers registered yet.</p> :
                    customers.map((c) => (
                      <label key={c.customerId} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem', borderBottom: '1px solid var(--gray-light)', cursor: 'pointer' }}>
                        <input type="checkbox" value={c.customerId} checked={multiChecked.includes(c.customerId)} onChange={(e) => setMultiChecked((prev) => e.target.checked ? [...prev, c.customerId] : prev.filter((x) => x !== c.customerId))} />
                        <span>{c.displayName} ({c.customerId})</span>
                      </label>
                    ))}
                </div>
              </div>
            )}

            <button type="submit" className="btn btn-primary" style={{ background: 'var(--primary)', color: 'var(--chocolate)', padding: '1rem 2rem', borderRadius: '12px', fontWeight: 700, cursor: 'pointer' }}>
              <i className="fa-solid fa-paper-plane"></i> Send Notification
            </button>
          </form>
        </div>

        <h3 style={{ color: 'var(--chocolate)', marginBottom: '1rem' }}>📋 Notification History</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Time</th><th>Title</th><th>Type</th><th>Sent To</th><th>Status</th><th style={{ textAlign: 'center', width: '150px' }}>Actions</th></tr></thead>
            <tbody id="admin-notifications-table">
              {notificationHistory.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No notifications sent yet.</td></tr>
              ) : (
                notificationHistory.slice().reverse().map((n) => (
                  <tr key={n.id}>
                    <td>{n.createdAt}</td>
                    <td style={{ fontSize: '0.85rem', color: 'var(--gray-muted)' }}>{n.createdTime}</td>
                    <td style={{ fontWeight: 700, color: 'var(--chocolate)' }}>{n.title}</td>
                    <td><span style={{ background: typeColors[n.type] || 'rgba(108, 117, 125, 0.1)', padding: '0.25rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700 }}>{n.type}</span></td>
                    <td>{n.sentTo}</td>
                    <td><span style={{ color: 'var(--secondary)', fontWeight: 700 }}>{n.status}</span></td>
                    <td style={{ textAlign: 'center' }}>
                      <button onClick={() => showToast('success', `Title: ${n.title}\nMessage: ${n.message}\nType: ${n.type}\nSent To: ${n.sentTo}\nRecipients: ${n.recipients.length}\nStatus: ${n.status}\nCreated: ${n.createdAt} ${n.createdTime}`)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', marginRight: '0.5rem' }} title="View"><i className="fa-solid fa-eye"></i></button>
                      <button onClick={() => resend(n.id)} style={{ background: 'transparent', border: 'none', color: 'var(--secondary)', cursor: 'pointer', marginRight: '0.5rem' }} title="Resend"><i className="fa-solid fa-paper-plane"></i></button>
                      <button onClick={() => delHistory(n.id)} style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer' }} title="Delete"><i className="fa-solid fa-trash"></i></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Security Tab ----------------
function SecurityTab({ onOpenRecovery, onOpenPassword, onUpdateAdminEmail }: { onOpenRecovery: () => void; onOpenPassword: () => void; onUpdateAdminEmail: (email: string, otp: string) => Promise<void> }) {
  const { adminSecurity } = useSite();
  const [aeEmail, setAeEmail] = useState('');
  const [aeOtpSent, setAeOtpSent] = useState(false);
  const [aeOtp, setAeOtp] = useState('');
  const [aeCountdown, setAeCountdown] = useState(0);
  const { sendOtpEmail } = useSite();
  const { showToast, addSecurityActivity } = useSite();

  const sendAeOtp = async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(aeEmail)) { showToast('error', 'Email format is invalid.'); return; }
    const result = await sendOtpEmail(aeEmail, 'admin_email_change');
    if (result.success) {
      setAeOtpSent(true);
      addSecurityActivity('Admin Email OTP Sent', 'Success');
      let c = 60; setAeCountdown(c);
      const iv = setInterval(() => { c -= 1; if (c < 0) { clearInterval(iv); setAeCountdown(0); } else setAeCountdown(c); }, 1000);
    } else {
      showToast('error', result.error || 'Failed to send verification code');
    }
  };

  const adminEmail = adminSecurity.adminEmail || adminSecurity.recoveryEmail || 'Not configured';
  const [datePart, timePart] = (adminSecurity.lastEmailUpdated || '').split(', ');
  const history = adminSecurity.loginHistory || [];

  return (
    <div id="tab-security" style={{ display: 'block' }}>
      <div className="admin-card">
        <h2>
          <span><i className="fa-solid fa-shield" style={{ color: 'var(--chocolate)' }}></i> Security Settings</span>
        </h2>
        <p style={{ color: 'var(--gray-muted)', margin: '-0.75rem 0 1.5rem' }}>Manage your Admin account security and monitor login activity.</p>

        <div className="security-cards">
          <div className="security-card">
            <h3><i className="fa-solid fa-key"></i> Last Password Updated</h3>
            <div className="security-info">
              <div className="security-info-item"><span className="label">Date:</span><span className="value" id="security-last-password-date">{adminSecurity.lastPasswordChanged?.date || 'Not changed yet'}</span></div>
              <div className="security-info-item"><span className="label">Time:</span><span className="value" id="security-last-password-time">{adminSecurity.lastPasswordChanged?.time || '--:--'}</span></div>
            </div>
          </div>

          <div className="security-card">
            <h3><i className="fa-solid fa-envelope"></i> Admin Email Settings</h3>
            <div className="security-info">
              <div className="security-info-item"><span className="label">Current Email:</span><span className="value" id="security-admin-email">{adminEmail}</span></div>
            </div>
            <div style={{ marginTop: '1rem' }}>
              <label htmlFor="new-admin-email" style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>New Admin Email</label>
              <div className="password-input-wrapper">
                <input type="email" id="new-admin-email" className="password-input" placeholder="Enter New Admin Email" value={aeEmail} onChange={(e) => setAeEmail(e.target.value)} />
              </div>
            </div>
            <div className="otp-section" style={{ marginTop: '1rem' }}>
              <button type="button" className="send-otp-btn" id="admin-email-otp-btn" onClick={sendAeOtp} disabled={aeCountdown > 0}>
                <i className="fa-solid fa-paper-plane"></i> {aeCountdown > 0 ? `Resend available in ${aeCountdown}s` : aeOtpSent ? 'Resend OTP' : 'Send Verification OTP'}
              </button>
              {aeOtpSent && (
                <div id="admin-email-otp-input-section" style={{ display: 'block', marginTop: '1rem' }}>
                  <label htmlFor="admin-email-otp-code" style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Enter Verification Code</label>
                  <div className="password-input-wrapper">
                    <input type="text" id="admin-email-otp-code" className="password-input" placeholder="Enter 6-digit code" maxLength={6} pattern="[0-9]{6}" value={aeOtp} onChange={(e) => setAeOtp(e.target.value.replace(/\D/g, ''))} />
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--gray-muted)', marginTop: '0.5rem' }}>Code expires in 5 minutes. Maximum 5 attempts.</p>
                </div>
              )}
            </div>
            <button type="button" className="password-submit-btn" id="admin-email-submit-btn" disabled={!(aeOtpSent && aeOtp.length === 6)} onClick={() => onUpdateAdminEmail(aeEmail, aeOtp)}>
              Update Admin Email
            </button>
          </div>

          <div className="security-card">
            <h3><i className="fa-solid fa-clock"></i> Last Email Updated</h3>
            <div className="security-info">
              <div className="security-info-item"><span className="label">Date:</span><span className="value" id="security-last-email-updated-date">{datePart || 'Not changed yet'}</span></div>
              <div className="security-info-item"><span className="label">Time:</span><span className="value" id="security-last-email-updated-time">{timePart || '--:--'}</span></div>
            </div>
          </div>

          <div className="security-card">
            <h3><i className="fa-solid fa-chart-line"></i> Security Statistics</h3>
            <div className="security-info">
              <div className="security-info-item"><span className="label">Password Changes:</span><span className="value" id="security-password-changes">{adminSecurity.passwordChangeCount || 0}</span></div>
              <div className="security-info-item"><span className="label">Password Resets:</span><span className="value" id="security-password-resets">{adminSecurity.passwordResetCount || 0}</span></div>
              <div className="security-info-item"><span className="label">Failed Login Attempts:</span><span className="value" id="security-failed-logins">{adminSecurity.failedLoginCount || 0}</span></div>
              <div className="security-info-item"><span className="label">Last Successful Login:</span><span className="value" id="security-last-login">{adminSecurity.lastSuccessfulLogin || 'Never'}</span></div>
            </div>
          </div>

          <div className="security-card">
            <h3><i className="fa-solid fa-envelope"></i> Email OTP Status</h3>
            <div className="security-info">
              <div className="security-info-item"><span className="label">Admin Recovery Email:</span><span className="value" id="security-recovery-email">{adminSecurity.recoveryEmail || 'Not configured'}</span></div>
              <div className="security-info-item"><span className="label">Last Email Updated:</span><span className="value" id="security-last-email-updated">{adminSecurity.lastEmailUpdated || 'Never'}</span></div>
              <div className="security-info-item"><span className="label">OTP Enabled:</span><span className="value" id="security-otp-enabled">{adminSecurity.otpEnabled ? 'Yes' : 'No'}</span></div>
              <div className="security-info-item"><span className="label">OTP Expiry:</span><span className="value">5 minutes</span></div>
            </div>
            <button onClick={onOpenPassword} style={{ marginTop: '1rem', background: 'var(--primary)', color: 'var(--chocolate)', border: 'none', borderRadius: '12px', padding: '0.75rem 1.5rem', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s ease' }}>
              <i className="fa-solid fa-key"></i> Change Password
            </button>
            <button onClick={onOpenRecovery} style={{ marginTop: '0.5rem', background: 'var(--gray-light)', color: 'var(--chocolate)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '0.75rem 1.5rem', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s ease' }}>
              <i className="fa-solid fa-pen"></i> Update Recovery Email
            </button>
          </div>

          <div className="security-card">
            <h3><i className="fa-solid fa-at"></i> Recovery Email Settings</h3>
            <div className="security-info">
              <div className="security-info-item"><span className="label">Current Email:</span><span className="value" id="security-current-email">{adminSecurity.recoveryEmail || 'Not configured'}</span></div>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--gray-muted)', marginTop: '0.75rem', marginBottom: '1rem' }}>This email receives OTP verification codes for Admin password recovery.</p>
            <button onClick={onOpenRecovery} style={{ background: 'var(--primary)', color: 'var(--chocolate)', border: 'none', borderRadius: '12px', padding: '0.75rem 1.5rem', fontSize: '0.9rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s ease' }}>
              <i className="fa-solid fa-pen"></i> Change Email
            </button>
          </div>
        </div>

        <h3 style={{ color: 'var(--chocolate)', marginBottom: '1rem', marginTop: '2rem' }}>🛡️ Admin Security Activity</h3>
        <div className="table-wrap">
          <table className="login-history-table">
            <thead><tr><th>Date</th><th>Time</th><th>Action</th><th>Status</th></tr></thead>
            <tbody id="security-activity-table">
              {history.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: 'var(--gray-muted)' }}>No security activity recorded yet.</td></tr>
              ) : (
                history.map((a, i) => (
                  <tr key={i}>
                    <td>{a.date}</td><td>{a.time}</td><td>{a.action}</td>
                    <td className={a.status === 'Success' ? 'status-success' : 'status-failed'}>{a.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- Customer Modal ----------------
function CustomerModal({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  if (!customer) return null;
  const info = [
    { icon: 'fa-id-card', label: 'Customer ID', value: customer.customerId },
    { icon: 'fa-user', label: 'User ID', value: customer.userId },
    { icon: 'fa-phone', label: 'Mobile Number', value: customer.mobile },
    { icon: 'fa-user-circle', label: 'Display Name', value: customer.displayName },
    { icon: 'fa-envelope', label: 'Email', value: customer.email || 'Not provided' },
    { icon: 'fa-venus-mars', label: 'Gender', value: customer.gender || 'Not provided' },
    { icon: 'fa-calendar', label: 'Date of Birth', value: customer.dob || 'Not provided' },
    { icon: 'fa-calendar-day', label: 'Joined Date', value: customer.joinedDate },
    { icon: 'fa-clock', label: 'Joined Time', value: customer.joinedTime },
    { icon: 'fa-signal', label: 'Status', value: customer.status, isStatus: true },
    { icon: 'fa-shopping-cart', label: 'Total Orders', value: customer.orders?.length ?? 0 },
    { icon: 'fa-heart', label: 'Wishlist Items', value: customer.wishlist?.length ?? 0 },
    { icon: 'fa-map-marker-alt', label: 'Saved Addresses', value: customer.addresses?.length ?? 0 },
  ];
  return (
    <div className="customer-modal-backdrop active" id="customer-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="customer-modal" id="customer-modal">
        <div className="customer-modal-header">
          <div className="customer-modal-decoration">🍃</div>
          <button className="customer-modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="customer-modal-avatar">
          <span id="modal-customer-initial">{customer.displayName.charAt(0).toUpperCase()}</span>
          <div className="verified-badge"><i className="fa-solid fa-check"></i></div>
        </div>
        <div className="customer-modal-title">
          <h2>Customer Details</h2>
          <p>Here is the complete information for this customer.</p>
        </div>
        <div className="customer-info-grid" id="customer-info-grid">
          {info.map((i) => (
            <div className="customer-info-row" key={i.label}>
              <div className="customer-info-icon"><i className={`fa-solid ${i.icon}`}></i></div>
              <div className="customer-info-content">
                <div className="customer-info-label">{i.label}</div>
                <div className="customer-info-value">
                  {i.isStatus
                    ? <span className={`customer-status-badge ${String(i.value).toLowerCase()}`}>{i.value}</span>
                    : String(i.value)}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="customer-modal-footer">
          <div className="customer-modal-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/fruitingo_logo.png" alt="Fruitingo" />
            <span>Pure Goodness. Happier Lives.</span>
          </div>
          <button className="customer-modal-ok-btn" onClick={onClose}>OK</button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Dashboard ----------------
export default function AdminDashboard({ onOpenPassword, onOpenRecovery }: { onOpenPassword: () => void; onOpenRecovery: () => void }) {
  const { setAdminLoggedIn, adminSecurity, setAdminSecurity, addSecurityActivity, showToast } = useSite();
  const [tab, setTab] = useState<Tab>('products');
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);

  const updateAdminEmail = async (email: string, otp: string) => {
    // Server verifies the OTP (sent to ADMIN_EMAIL) and the admin session atomically.
    try {
      const res = await fetch('/api/admin/security/email', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        showToast('error', json.error === 'Invalid verification code' ? 'Invalid verification code.' : json.error || 'OTP verification failed.');
        addSecurityActivity('Admin Email Update Failed', 'Failed - Invalid OTP');
        return;
      }
    } catch {
      showToast('error', 'Network error. Please try again.');
      addSecurityActivity('Admin Email Update Failed', 'Failed - Network error');
      return;
    }
    const now = new Date();
    setAdminSecurity({ ...adminSecurity, adminEmail: email, recoveryEmail: email, lastEmailUpdated: `${now.toLocaleDateString()}, ${now.toLocaleTimeString()}` });
    addSecurityActivity('Admin Email Changed', 'Success');
    showToast('success', 'Admin email updated successfully');
  };

  const logout = async () => {
    addSecurityActivity('Admin Logout', 'Success');
    // Destroy the server-side session (httpOnly cookie + DB row) so the
    // token cannot be reused after logout.
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // local logout proceeds regardless
    }
    sessionStorage.removeItem('fruitingo_admin_logged_in');
    setAdminLoggedIn(false);
  };

  return (
    <div id="admin-dashboard-container" style={{ display: 'block' }}>
      <div className="admin-container">
        <div className="dashboard-header">
          <h1>Fruitingo Admin Dashboard</h1>
          <p>Manage products, customer orders, and submitted feedback.</p>
          <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            {TABS.map((t) => (
              <button
                key={t.key}
                className={`btn tab-btn${tab === t.key ? ' active' : ''}`}
                id={`tab-btn-${t.key}`}
                onClick={() => setTab(t.key)}
                style={{ borderRadius: '30px', padding: '0.6rem 1.5rem', fontWeight: 700, ...(tab !== t.key ? { background: 'var(--gray-light)', border: '1px solid var(--border-color)', color: 'var(--chocolate)' } : {}) }}
              >
                <i className={`fa-solid ${t.icon}`}></i> {t.label}
              </button>
            ))}
            <button className="btn" onClick={logout} style={{ borderRadius: '30px', padding: '0.6rem 1.5rem', fontWeight: 700, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', color: '#EF4444', cursor: 'pointer' }}>
              <i className="fa-solid fa-right-from-bracket"></i> Logout
            </button>
          </div>
        </div>

        {tab === 'products' && <div id="tab-products" className="admin-grid-full" style={{ display: 'grid' }}><ProductsTab /></div>}
        {tab === 'orders' && <OrdersTab />}
        {tab === 'feedback' && <FeedbackTab />}
        {tab === 'contact' && <ContactTab />}
        {tab === 'customers' && <CustomersTab onViewCustomer={setViewingCustomer} />}
        {tab === 'notifications' && <NotificationsTab />}
        {tab === 'security' && <SecurityTab onOpenRecovery={onOpenRecovery} onOpenPassword={onOpenPassword} onUpdateAdminEmail={updateAdminEmail} />}
      </div>

      <CustomerModal customer={viewingCustomer} onClose={() => setViewingCustomer(null)} />
    </div>
  );
}
