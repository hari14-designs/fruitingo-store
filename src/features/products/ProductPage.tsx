'use client';

import '@/features/products/products.css';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSite } from '@/context/SiteContext';
import { getRatingStarsHTML } from '@/lib/utils';
import type { Product } from '@/lib/types';

const NUTRITION_ITEMS: { key: keyof NonNullable<Product['nutritionDetails']>; label: string; unit: string; icon: string }[] = [
  { key: 'calories', label: 'Calories', unit: 'kcal', icon: '🔥' },
  { key: 'protein', label: 'Protein', unit: 'g', icon: '💪' },
  { key: 'carbohydrates', label: 'Carbs', unit: 'g', icon: '🍞' },
  { key: 'dietaryFibre', label: 'Fibre', unit: 'g', icon: '🌾' },
  { key: 'potassium', label: 'Potassium', unit: 'mg', icon: '🍌' },
  { key: 'iron', label: 'Iron', unit: 'mg', icon: '🩸' },
  { key: 'calcium', label: 'Calcium', unit: 'mg', icon: '🦴' },
  { key: 'fat', label: 'Fat', unit: 'g', icon: '🥑' },
];

export default function ProductPage() {
  const { products, ready, addToCart } = useSite();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>('');
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (ready && products.length > 0 && !selectedId) {
      setSelectedId(products[0].id);
    }
  }, [ready, products, selectedId]);

  const product = products.find((p) => p.id === selectedId) || products[0];

  const selectProduct = (id: string) => {
    if (id === selectedId) return;
    setFading(true);
    setTimeout(() => {
      setSelectedId(id);
      setFading(false);
    }, 300);
  };

  const addMain = () => {
    if (selectedId) addToCart(selectedId, 1, true);
    else window.alert('Please select a product package first.');
  };

  const buyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    if (selectedId) {
      addToCart(selectedId, 1, false);
      router.push('/checkout');
    } else {
      window.alert('Please select a product package first.');
    }
  };

  return (
    <div className="product-details-container">
      <div className="main-showcase">
        <div className="product-gallery">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product?.image || '/images/fruitingo_product.jpg'}
            alt="Fruitingo Nendran Banana Powder Detail view"
            className={fading ? 'fade-out' : ''}
            style={{ transition: 'opacity 0.3s ease' }}
          />
        </div>

        <div className="purchase-card">
          <h1 id="product-name" style={{ opacity: fading ? 0 : 1, transition: 'opacity 0.15s ease' }}>
            {product?.name || 'Fruitingo Nendran Powder'}
          </h1>
          <div className="product-rating" id="product-rating" style={{ marginBottom: '0.5rem', display: product?.rating ? 'flex' : 'none', alignItems: 'center', gap: '0.25rem' }}>
            {product?.rating ? (
              <>
                <span dangerouslySetInnerHTML={{ __html: getRatingStarsHTML(product.rating) }} />
                <span>{product.rating} ({product.reviewsCount} Ratings)</span>
              </>
            ) : null}
          </div>
          <p className="tagline" id="product-tagline" style={{ opacity: fading ? 0 : 1, transition: 'opacity 0.15s ease' }}>
            {product?.desc || '100% natural raw banana supplement sourced directly from sustainable South Indian orchards.'}
          </p>

          <span className="pack-selector-label"><i className="fa-solid fa-box-open"></i> Select Weight &amp; Quantity</span>
          <div className="pack-option-grid" id="product-option-grid">
            {products.length === 0 ? (
              <p style={{ color: 'var(--gray-muted)' }}>No product packages available.</p>
            ) : (
              products.map((p, idx) => (
                <div
                  key={p.id}
                  className={`pack-item${p.id === selectedId || (!selectedId && idx === 0) ? ' active' : ''}`}
                  data-id={p.id}
                  onClick={() => selectProduct(p.id)}
                >
                  <div className="pack-info">
                    <h4>{p.name}</h4>
                    <p>{(p.desc || '').substring(0, 75)}...</p>
                    {p.nutrition ? (
                      <div style={{ fontSize: '0.75rem', color: 'var(--secondary)', marginTop: '4px' }}>
                        <i className="fa-solid fa-leaf"></i> {p.nutrition}
                      </div>
                    ) : null}
                  </div>
                  <div className="pack-price" style={{ textAlign: 'right' }}>
                    {p.strikePrice ? <del style={{ color: 'var(--gray-muted)', fontSize: '0.8rem', marginRight: '0.5rem' }}>₹{p.strikePrice}</del> : null}
                    <br />₹{p.price}
                  </div>
                </div>
              ))
            )}
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '2rem' }}>
            <button className="btn btn-primary" id="btn-add-main" onClick={addMain} style={{ flexGrow: 1, padding: '1.1rem', borderRadius: '14px' }}>
              <i className="fa-solid fa-cart-plus"></i> Add to Cart
            </button>
            <a href="/checkout" className="btn btn-secondary" id="btn-buy-instant" onClick={buyNow} style={{ flexGrow: 1, padding: '1.1rem', borderRadius: '14px', textAlign: 'center' }}>
              Buy Now
            </a>
          </div>

          <div className="nutrition-section" id="nutrition-section">
            <div className="nutrition-header">
              <h3>🥗 Nutritional Facts &amp; Ingredients</h3>
            </div>

            <div className="nutrition-cards-grid" id="nutrition-cards">
              {product?.nutritionDetails
                ? NUTRITION_ITEMS.filter((item) => product.nutritionDetails?.[item.key] !== null && product.nutritionDetails?.[item.key] !== undefined).map((item) => (
                    <div className="nutrition-card-item" key={item.key}>
                      <div className="nutrition-icon">{item.icon}</div>
                      <div className="nutrition-value">
                        <div className="nutrition-label">{item.label}</div>
                        <div className="nutrition-amount">{product.nutritionDetails?.[item.key]} {item.unit}</div>
                      </div>
                    </div>
                  ))
                : null}
            </div>

            <div className="info-card" id="ingredients-card">
              <h4>🌿 Ingredients</h4>
              <p id="ingredients-text">{product?.ingredients || '100% Raw Sun-Dried Nendran Banana. No preservatives. No artificial colours. No added sugar.'}</p>
            </div>

            <div className="info-card" id="storage-card">
              <h4>📦 Storage Instructions</h4>
              <p id="storage-text">{product?.storageInstructions || 'Store in a cool and dry place. Reseal after opening. Keep away from moisture.'}</p>
            </div>

            <div className="info-card" id="benefits-card">
              <h4>💚 Health Benefits</h4>
              <div className="benefits-chips" id="benefits-chips">
                {(product?.healthBenefits || []).map((b) => (
                  <span className="benefit-chip" key={b}>{b}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', marginBottom: '5rem' }} />

      <div className="details-grid">
        <div>
          <div className="nutrition-header-text">
            <h2 style={{ fontSize: '2.25rem', color: 'var(--chocolate)', fontWeight: 800, marginBottom: '1rem' }}>Nutritional Fact Sheet</h2>
            <p style={{ color: 'var(--gray-muted)', fontSize: '1.05rem' }}>Fruitingo is processed below 45°C to preserve natural vitamins, potassium, and active starch structures. Check the high nutritional values below.</p>
          </div>

          <div className="nutrition-card">
            <h3>Nutrition Facts</h3>
            <div className="nutrition-serving">Serving Size: 1 scoop (approx 10g) <br />Servings Per Container: 25</div>
            <div className="nutrition-calories"><span>Calories</span><span>36 kcal</span></div>
            <div className="nutrition-row bold"><span>Amount Per Serving</span><span>% Daily Value*</span></div>
            <div className="nutrition-row bold"><span>Total Fat 0g</span><span>0%</span></div>
            <div className="nutrition-row indent"><span>Saturated Fat 0g</span><span>0%</span></div>
            <div className="nutrition-row indent"><span>Trans Fat 0g</span><span>0%</span></div>
            <div className="nutrition-row bold"><span>Cholesterol 0mg</span><span>0%</span></div>
            <div className="nutrition-row bold"><span>Sodium 2mg</span><span>0.1%</span></div>
            <div className="nutrition-row bold"><span>Total Carbohydrates 8.5g</span><span>3.1%</span></div>
            <div className="nutrition-row indent"><span>Dietary Fiber 1.2g</span><span>4.8%</span></div>
            <div className="nutrition-row indent"><span>Total Sugars 0.4g</span><span>-</span></div>
            <div className="nutrition-row bold"><span>Protein 0.6g</span><span>1.2%</span></div>
            <div className="nutrition-row bold no-border"><span>Potassium 120mg</span><span>3.4%</span></div>
            <div className="nutrition-row no-border"><span>Calcium 15mg</span><span>1.5%</span></div>
            <div className="nutrition-row no-border"><span>Vitamin B6 0.12mg</span><span>6.0%</span></div>
            <div className="nutrition-footer">* Percent Daily Values are based on a 2,000 calorie diet. Your daily values may be higher or lower depending on your calorie needs.</div>
          </div>
        </div>

        <div>
          <h2 style={{ fontSize: '2.25rem', color: 'var(--chocolate)', fontWeight: 800, marginBottom: '2rem' }}><i className="fa-solid fa-kitchen-set"></i> Preparation Guide</h2>
          {[
            { n: '1', t: 'Measure Ingredients', p: 'Take 2 scoops (approx 20g) of Fruitingo Nendran Banana powder in a clean cooking pan. Add 1 cup (200ml) of milk or water.' },
            { n: '2', t: 'Whisk Out Lumps', p: 'Whisk the mixture thoroughly before heating. Ensure there are absolutely no dry lumps remaining in the pan.' },
            { n: '3', t: 'Cook on Low Flame', p: 'Place the pan on low-to-medium heat. Stir continuously for 5 to 8 minutes. The mixture will begin to glaze and thicken.' },
            { n: '4', t: 'Sweeten & Serve', p: 'Turn off heat. Add organic jaggery powder, dates syrup, or a teaspoon of ghee for flavor. Serve warm.' },
          ].map((s) => (
            <div className="prep-step-card" key={s.n}>
              <div className="prep-step-num">{s.n}</div>
              <div className="prep-step-body">
                <h4>{s.t}</h4>
                <p>{s.p}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
