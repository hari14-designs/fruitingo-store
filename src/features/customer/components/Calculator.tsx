'use client';

import { useEffect, useState } from 'react';
import { useSite } from '@/context/SiteContext';

// Ports initRecipeCalc from main.js
export default function Calculator() {
  const [age, setAge] = useState('adult');
  const [goal, setGoal] = useState('bake');
  const [result, setResult] = useState<{ dosage: string; guide: string; benefits: string; goalText: string } | null>(null);

  const calculate = () => {
    let dosage = '';
    let guide = '';
    let benefits = '';

    if (age === 'baby') {
      dosage = '1 - 2 Teaspoons (5-10g) daily';
      guide = "Mix with warm milk or water, cook on low flame for 5-8 mins until it thickens. Add organic jaggery or a pinch of ghee for extra taste.";
      benefits = "High in potassium and starch, extremely gentle on baby's stomach, helps in healthy weight gain and natural bone development.";
    } else if (age === 'toddler') {
      dosage = '1 - 2 Tablespoons (15-30g) daily';
      guide = 'Stir into fresh porridge, fruit purée, curd, or puddings. Can also be baked into soft banana cakes.';
      benefits = 'Improves digestion, builds natural immunity, provides sustained energy for active toddlers, and prevents common constipation.';
    } else {
      dosage = '2 - 3 Tablespoons (30-45g) daily';
      guide = 'Add to morning milkshakes, oats, gym protein shakes, or use as a 100% gluten-free baking flour substitute.';
      benefits = 'Excellent pre-workout energy source, rich in prebiotic fiber that supports gut health, keeps you full for longer, and aids post-workout recovery.';
    }

    let goalText = '';
    switch (goal) {
      case 'weight':
        goalText = '<strong>Weight Gain Tip:</strong> Cook with full-fat milk and top with crushed dried fruits or a teaspoon of home-made ghee.';
        break;
      case 'digest':
        goalText = '<strong>Gut Health Tip:</strong> Prepare as a warm porridge or mix with warm water and a pinch of cumin/cardamom powder.';
        break;
      case 'bake':
        goalText = '<strong>Baking Tip:</strong> Substitute up to 30% of normal wheat flour with Fruitingo powder to make cakes ultra-moist and nutritious.';
        break;
      case 'immunity':
        goalText = '<strong>Immunity Tip:</strong> Add a pinch of dry ginger powder and turmeric while cooking the health mix.';
        break;
    }

    setResult({ dosage, guide, benefits, goalText });
  };

  return (
    <div className="calculator-box">
      <div className="form-group">
        <label htmlFor="calc-age">Select Age Group</label>
        <select id="calc-age" className="form-select" value={age} onChange={(e) => setAge(e.target.value)}>
          <option value="baby">6 - 12 Month Baby</option>
          <option value="toddler">1 - 3 Year Toddler</option>
          <option value="adult">Kids &amp; Adults (Workout/Dietary)</option>
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="calc-goal">Primary Wellness Goal</label>
        <select id="calc-goal" className="form-select" value={goal} onChange={(e) => setGoal(e.target.value)}>
          <option value="weight">Healthy Weight Gain / Fueling</option>
          <option value="digest">Better Digestion &amp; Gut Health</option>
          <option value="bake">Cooking &amp; Gluten-free Baking</option>
          <option value="immunity">Boosting Immune Health</option>
        </select>
      </div>

      <button
        className="btn btn-primary"
        id="btn-calculate"
        style={{ width: '100%', padding: '1rem', borderRadius: '12px', marginTop: '1rem' }}
        onClick={calculate}
      >
        <i className="fa-solid fa-calculator"></i> Calculate Dosage
      </button>

      <div id="calc-result" className={`calc-result${result ? ' active' : ''}`}>
        {result && (
          <>
            <span className="result-badge"><i className="fa-solid fa-circle-check"></i> Recommended Dosage</span>
            <div className="result-value">{result.dosage}</div>
            <div className="result-guide">
              <p style={{ marginBottom: '0.75rem' }}><strong>How to prepare:</strong> {result.guide}</p>
              <p style={{ marginBottom: '0.75rem' }}><strong>Health Benefits:</strong> {result.benefits}</p>
              <p style={{ color: 'var(--primary)', fontSize: '0.9rem' }} dangerouslySetInnerHTML={{ __html: result.goalText }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
