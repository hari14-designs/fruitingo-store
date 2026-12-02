import HeroSlider from '@/features/customer/components/HeroSlider';
import ProductsGrid from '@/features/customer/components/ProductsGrid';
import Calculator from '@/features/customer/components/Calculator';
import ReviewsSection from '@/features/customer/components/ReviewsSection';

export default function HomePage() {
  return (
    <main>
      <HeroSlider />

      <section className="why-choose" id="why-choose" aria-labelledby="why-choose-heading">
        <div className="why-choose-inner">
          <div className="why-choose-header why-choose-reveal">
            <span className="why-choose-badge">🌿 100% Natural Banana Flour</span>
            <h2 id="why-choose-heading">PURE NENDRAN BANANA GOODNESS</h2>
            <p>Fruitingo Nendran Banana Flour is made from carefully selected raw Nendran bananas, bringing you pure, natural goodness in a simple and easy-to-use form.</p>
          </div>

          <div className="why-choose-grid">
            <article className="why-choose-card why-choose-reveal" style={{ '--delay': '0.08s' } as React.CSSProperties}>
              <div className="why-choose-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path d="M16 34c1.2 6 8.4 9.6 16.2 5.6 7-3.6 10-11.2 8.2-18.2-1.6-6.4-7.6-10-13.8-8.2" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M26.4 13.6c-.4 4.8 1.2 10.2 5.2 14.4" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M24.8 12.2c-1.6-2.4-4.4-3.6-7.2-3.2" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </div>
              <h3>EASY TO PREPARE</h3>
              <p>Enjoy it as a smooth porridge or mix it into dosa batter, pancakes, smoothies, and your favorite baking recipes.</p>
            </article>

            <article className="why-choose-card why-choose-reveal" style={{ '--delay': '0.16s' } as React.CSSProperties}>
              <div className="why-choose-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path d="M12 20h24l-2.2 16.4A4 4 0 0 1 29.8 40H18.2a4 4 0 0 1-4-3.6L12 20Z" stroke="#D8C27A" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M10 20h28" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M18 20V14a6 6 0 0 1 12 0v6" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </div>
              <h3>SIMPLE, CLEAN INGREDIENTS</h3>
              <p>Made with 100% raw Nendran bananas — no preservatives, no added sugar, and no artificial additives.</p>
            </article>

            <article className="why-choose-card why-choose-reveal" style={{ '--delay': '0.24s' } as React.CSSProperties}>
              <div className="why-choose-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path d="M24 40c10-6.4 16-13.6 16-22.4C40 10.8 33.2 8 24 8 14.8 8 8 10.8 8 17.6 8 26.4 14 33.6 24 40Z" stroke="#D8C27A" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M24 8v32" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M16 18c2.4 2.4 5.2 3.6 8 3.6s5.6-1.2 8-3.6" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </div>
              <h3>CAREFULLY DEHYDRATED</h3>
              <p>Each banana is carefully washed, peeled, thinly sliced, dehydrated at a controlled temperature, and finely powdered to preserve its natural quality.</p>
            </article>

            <article className="why-choose-card why-choose-reveal" style={{ '--delay': '0.32s' } as React.CSSProperties}>
              <div className="why-choose-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path d="M24 8 10 13.2v10.4c0 8.8 5.6 14.8 14 17.6 8.4-2.8 14-8.8 14-17.6V13.2L24 8Z" stroke="#D8C27A" strokeWidth="1.6" strokeLinejoin="round" />
                  <path d="M18 24.4 22.2 28.6 30.4 19.6" stroke="#D8C27A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3>PURE &amp; TRUSTED QUALITY</h3>
              <p>Naturally processed with care to retain the authentic goodness of Nendran bananas for everyday nutrition.</p>
            </article>
          </div>

          <div className="why-choose-pills why-choose-reveal" style={{ '--delay': '0.4s' } as React.CSSProperties}>
            <span className="why-choose-pill">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10.5 8 14l7.5-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              NO PRESERVATIVES
            </span>
            <span className="why-choose-pill">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10.5 8 14l7.5-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              NO ADDED SUGAR
            </span>
            <span className="why-choose-pill">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10.5 8 14l7.5-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              NO ARTIFICIAL ADDITIVES
            </span>
          </div>
        </div>
      </section>

      <section className="products-section" id="shop">
        <div className="section-container">
          <div className="section-header">
            <h2>Choose Your Pack</h2>
            <p>Order fresh batches of Fruitingo Nendran Banana Powder. Ships within 24 hours of packing.</p>
          </div>
          <ProductsGrid />
        </div>
      </section>

      <section className="calculator-section">
        <div className="calculator-container">
          <div className="calculator-intro">
            <h2>Smart Dosage &amp; Recipe Calculator</h2>
            <p>Not sure how much Nendran banana powder to use? Select the age group and wellness goal, and our instant calculator will give you the perfect serving size and preparation directions!</p>
            <div className="calc-bullet">
              <i className="fa-solid fa-circle-check"></i>
              <p>Tailored portions from babies to senior citizens.</p>
            </div>
            <div className="calc-bullet">
              <i className="fa-solid fa-circle-check"></i>
              <p>Actionable culinary tips for gluten-free diets.</p>
            </div>
          </div>
          <Calculator />
        </div>
      </section>

      <section className="testimonials-section">
        <div className="section-container">
          <div className="section-header">
            <h2>Loved by 10,000+ Happy Families</h2>
            <p>See why mothers, health coaches, and home bakers prefer Fruitingo.</p>
          </div>
          <ReviewsSection />
        </div>
      </section>
    </main>
  );
}
