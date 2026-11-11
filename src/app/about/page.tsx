'use client';

import { useEffect, useRef, useState } from 'react';
import '@/styles/customer/about.css';

const FAQS = [
  {
    q: 'Is it safe to give Nendran Banana Powder to a 6-month-old baby?',
    a: 'Yes, absolutely. Raw Nendran Banana powder is a traditional first solid food recommended for babies in South India. It is highly digestible, hypoallergenic, and does not cause cold or cough, unlike regular bananas.',
  },
  {
    q: 'Are there any added sugars or artificial flavors?',
    a: 'No. Fruitingo Nendran Banana Powder contains exactly one ingredient: 100% raw Nendran bananas. We add zero white sugar, salt, milk solids, starch thickeners, or artificial colors.',
  },
  {
    q: 'How should I store the powder and what is the shelf life?',
    a: 'Our powder has a shelf life of 6 months from packaging. Once opened, transfer it to a dry, airtight jar. Store in a cool dry cupboard. You can also refrigerate it to preserve freshness longer in humid regions.',
  },
  {
    q: 'Does it help in baby weight gain?',
    a: 'Yes. Raw banana powder contains healthy complex carbohydrates and potassium that help in steady, natural weight gain in growing infants and toddlers, without causing bloating.',
  },
];

function Accordion() {
  const [open, setOpen] = useState<number | null>(null);
  const contentRefs = useRef<(HTMLDivElement | null)[]>([]);

  const toggle = (i: number) => {
    setOpen((prev) => {
      const next = prev === i ? null : i;
      // close others (handled by state)
      return next;
    });
  };

  useEffect(() => {
    contentRefs.current.forEach((el, i) => {
      if (!el) return;
      if (i === open) {
        el.style.maxHeight = el.scrollHeight + 'px';
        el.style.paddingBottom = '1.5rem';
        el.parentElement?.classList.add('active');
      } else {
        el.style.maxHeight = '0px';
        el.style.paddingBottom = '0px';
        el.parentElement?.classList.remove('active');
      }
    });
  }, [open]);

  return (
    <div className="accordion">
      {FAQS.map((f, i) => (
        <div className="accordion-item" key={i}>
          <div className="accordion-header" onClick={() => toggle(i)}>
            <span>{f.q}</span>
            <i className="fa-solid fa-chevron-down"></i>
          </div>
          <div
            className="accordion-content"
            ref={(el) => {
              contentRefs.current[i] = el;
            }}
          >
            <p>{f.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ContactBox() {
  const [form, setForm] = useState({ name: '', email: '', msg: '' });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    window.alert('Thank you! Your message has been received. Our team will contact you back in 24 hours.');
    setForm({ name: '', email: '', msg: '' });
  };
  return (
    <div className="contact-box">
      <h2>Have Questions? Reach Out!</h2>
      <p>Our nutrition experts and support team are here to help you choose the best diet plan for your family.</p>
      <form onSubmit={submit}>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="contact-name">Your Name</label>
            <input type="text" id="contact-name" className="form-input" placeholder="Enter name" required style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="form-group">
            <label htmlFor="contact-email">Email Address</label>
            <input type="email" id="contact-email" className="form-input" placeholder="Enter email" required style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="contact-msg">Message</label>
          <textarea id="contact-msg" className="form-input" rows={4} placeholder="How can we help you?" required style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)', resize: 'none' }} value={form.msg} onChange={(e) => setForm({ ...form, msg: e.target.value })}></textarea>
        </div>
        <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '1rem', borderRadius: '12px' }}>
          <i className="fa-solid fa-paper-plane"></i> Send Message
        </button>
      </form>
    </div>
  );
}

function DigitalJourneyCard() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.add('animate');
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => { if (entry.isIntersecting) entry.target.classList.add('show'); }),
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="digital-journey-section">
      <div className="digital-journey-card" ref={ref}>
        <div className="digital-journey-decoration-top">
          <i className="fa-solid fa-leaf digital-journey-leaf"></i>
        </div>
        <div className="digital-journey-content">
          <div className="digital-journey-label">OUR DIGITAL JOURNEY</div>
          <h2 className="digital-journey-heading">Website Launch</h2>
          <p className="digital-journey-description">While pursuing his degree in Artificial Intelligence and Data Science, <span className="founder-name">Hari Haran.L</span> built Fruitingo as his very first website. Designed and developed from scratch, Fruitingo began as a personal project to gain hands-on experience in web development and gradually grew into a complete e-commerce website focused on a clean, responsive, and user-friendly shopping experience.</p>
          <div className="digital-journey-signature">
            <div className="signature-divider"></div>
            <div className="signature-content">
              <h3 className="signature-name">Hari Haran.L</h3>
              <p className="signature-title">Founder &amp; Developer of Fruitingo</p>
            </div>
          </div>
          <div className="digital-journey-decoration-bottom">
            <i className="fa-solid fa-leaf digital-journey-leaf"></i>
          </div>
          <p className="digital-journey-caption">&quot;Every great journey begins with a single idea and the courage to build it.&quot;</p>
        </div>
      </div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <>
      <section className="about-hero">
        <h1>Birthed in South Indian Farms</h1>
        <p>Bringing you the natural goodness of pure sun-dried Nendran Bananas, directly from organic agricultural clusters to your kitchen table.</p>
      </section>

      <div className="about-container">
        <div className="story-block">
          <div className="story-content">
            <h2>The Premium Nendran Legacy</h2>
            <p>Nendran plantains (French Plantain variety) are exclusive fruits cultivated majorly in Kerala and parts of Western Tamil Nadu. Known for their unique starch properties, these bananas are rich in nutrition and highly prized in Ayurveda.</p>
            <p>We source raw, unripe bananas at the precise pre-ripening stage. This ensures the starch is resistant starch, acting as a prebiotic that feeds gut-healthy probiotics.</p>
          </div>
          <div className="story-image">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/fruitingo_product.jpg" alt="Fruitingo Banana farm sourcing" />
          </div>
        </div>

        <div className="story-block">
          <div className="story-image" style={{ order: 2 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/fruitingo_product.jpg" alt="Fruitingo Packing and Sun drying" />
          </div>
          <div className="story-content" style={{ order: 1 }}>
            <h2>Sun-Dried &amp; Cleanly Crafted</h2>
            <p>Traditional methods matter. Rather than relying on industrial dehydrators that operate at extreme temperatures and strip vital minerals, our bananas are micro-sliced and sun-dried in clean, enclosed solar domes.</p>
            <p>This retains the bright pale yellow color of the bananas and seals the delicate sweetness and vitamins. No artificial colors, preservatives, or sweeteners are added. It&apos;s just 100% pure banana.</p>
          </div>
        </div>
      </div>

      <section className="timeline-section">
        <div className="section-container">
          <div className="section-header">
            <h2>Our Sourcing &amp; Packing Journey</h2>
            <p>We trace every single banana back to organic orchards in Western Ghats foothills.</p>
          </div>
          <div className="timeline">
            {[
              { n: '1', t: 'Organic Farming', p: 'Naturally grown raw Nendran plantains cultivated by farmers under strict organic norms without chemical pesticides.' },
              { n: '2', t: 'Manual Hand-Picking', p: 'Only raw green bananas at optimal starch content are selected, washed thoroughly in running clean water, and peeled.' },
              { n: '3', t: 'Traditional Sun Drying', p: 'Bananas are cut into micro-slices and laid on pristine clean racks. They dry naturally under the hot tropical sun to retain maximum enzymes and nutrients.' },
              { n: '4', t: 'Fine Milling & Sealing', p: 'Dried banana chips are milled into a silky soft flour, double tested for impurities, and sealed immediately in food-safe bags.' },
            ].map((s) => (
              <div className="timeline-item" key={s.n}>
                <div className="timeline-dot">{s.n}</div>
                <div className="timeline-content">
                  <h3>{s.t}</h3>
                  <p>{s.p}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <DigitalJourneyCard />

      <div className="about-container">
        <section id="faq">
          <h2 style={{ fontSize: '2.25rem', color: 'var(--chocolate)', fontWeight: 800, textAlign: 'center', marginBottom: '1rem' }}>Frequently Asked Questions</h2>
          <p style={{ textAlign: 'center', color: 'var(--gray-muted)', marginBottom: '3rem' }}>All you need to know about preparing, storing, and buying Fruitingo Nendran Banana powder.</p>
          <Accordion />
        </section>
        <ContactBox />
      </div>
    </>
  );
}
