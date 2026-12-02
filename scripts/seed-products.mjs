// Seed the 3 default Fruitingo products into Supabase.
// Idempotent: upserts on legacy_id — safe to re-run.
// Reads credentials from .env.local; never prints secrets.
// Usage: node scripts/seed-products.mjs

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '')];
    }),
);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

// Exact copy of src/lib/data.ts defaultProducts
const products = [
  {
    legacy_id: 'fruitingo-250',
    name: 'Fruitingo Nendran Banana Powder (250g)',
    price: 249,
    strike_price: null,
    weight: '250g',
    description: '100% natural, preservative-free Nendran banana powder. Sourced directly from local farmers, sun-dried, and finely ground. Perfect baby food and nutritional health mix.',
    nutrition: null,
    image_url: '/images/fruitingo_product.jpg',
    rating: 4.8,
    reviews_count: 142,
    tag: 'Best Seller',
    stock_status: 'in-stock',
    stock_quantity: 50,
    nutrition_details: { calories: 357, protein: 3.5, carbohydrates: 82, dietaryFibre: 8.2, potassium: 450, iron: 1.2, calcium: 15, fat: 0.5 },
    ingredients: '100% Raw Sun-Dried Nendran Banana. No preservatives. No artificial colours. No added sugar.',
    storage_instructions: 'Store in a cool and dry place. Reseal after opening. Keep away from moisture.',
    health_benefits: ['Rich in Resistant Starch', 'Supports Gut Health', 'High Dietary Fibre', 'Natural Energy Source', 'Gluten-Free Alternative'],
    published: true,
  },
  {
    legacy_id: 'fruitingo-500',
    name: 'Fruitingo Premium Duo Pack (500g)',
    price: 469,
    strike_price: null,
    weight: '500g (2 x 250g)',
    description: 'Value duo pack. Store one and use one! Made from premium selected raw Nendran bananas. Rich in dietary fiber, potassium, and essential vitamins.',
    nutrition: null,
    image_url: '/images/fruitingo_product.jpg',
    rating: 4.9,
    reviews_count: 88,
    tag: 'Popular',
    stock_status: 'in-stock',
    stock_quantity: 35,
    nutrition_details: { calories: 357, protein: 3.5, carbohydrates: 82, dietaryFibre: 8.2, potassium: 450, iron: 1.2, calcium: 15, fat: 0.5 },
    ingredients: '100% Raw Sun-Dried Nendran Banana. No preservatives. No artificial colours. No added sugar.',
    storage_instructions: 'Store in a cool and dry place. Reseal after opening. Keep away from moisture.',
    health_benefits: ['Rich in Resistant Starch', 'Supports Gut Health', 'High Dietary Fibre', 'Natural Energy Source', 'Gluten-Free Alternative'],
    published: true,
  },
  {
    legacy_id: 'fruitingo-1000',
    name: 'Fruitingo Family Value Pack (1kg)',
    price: 899,
    strike_price: null,
    weight: '1kg (4 x 250g)',
    description: 'Ideal for healthy families, fitness enthusiasts, and baking. Use as a gluten-free flour replacement in cakes, cookies, and breads. High savings pack!',
    nutrition: null,
    image_url: '/images/fruitingo_product.jpg',
    rating: 4.9,
    reviews_count: 64,
    tag: 'Super Saver',
    stock_status: 'low-stock',
    stock_quantity: 8,
    nutrition_details: { calories: 357, protein: 3.5, carbohydrates: 82, dietaryFibre: 8.2, potassium: 450, iron: 1.2, calcium: 15, fat: 0.5 },
    ingredients: '100% Raw Sun-Dried Nendran Banana. No preservatives. No artificial colours. No added sugar.',
    storage_instructions: 'Store in a cool and dry place. Reseal after opening. Keep away from moisture.',
    health_benefits: ['Rich in Resistant Starch', 'Supports Gut Health', 'High Dietary Fibre', 'Natural Energy Source', 'Gluten-Free Alternative'],
    published: true,
  },
];

const { data, error } = await supabase
  .from('products')
  .upsert(products, { onConflict: 'legacy_id' })
  .select('legacy_id, name, price, published');

if (error) {
  console.error('Seed failed:', error.message);
  process.exit(1);
}

console.log(`Upserted ${data.length} products:`);
data.forEach((p) => console.log(` - ${p.legacy_id}: ${p.name} (₹${p.price}, published=${p.published})`));

// Verify count of published products
const { count, error: countErr } = await supabase
  .from('products')
  .select('id', { count: 'exact', head: true })
  .eq('published', true);

if (countErr) console.error('Count check failed:', countErr.message);
else console.log(`Total published products in DB: ${count}`);
