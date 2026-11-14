// GET /api/products — public product list (published only).
// Reads Supabase; falls back to nothing if unavailable (client keeps localStorage cache).

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/admin';
import { listProducts } from '@/lib/services/repository';
import { requireAdmin } from '@/lib/auth';

export async function GET() {
  try {
    const products = await listProducts();
    return NextResponse.json({ success: true, products });
  } catch (e) {
    console.error('products fetch failed:', e);
    return NextResponse.json({ success: false, error: 'Products unavailable' }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { upsertProduct } = await import('@/lib/services/repository');
    const body = await req.json();
    if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
      return NextResponse.json({ success: false, error: 'Product name is required' }, { status: 400 });
    }
    if (!body.weight || typeof body.weight !== 'string' || !body.weight.trim()) {
      return NextResponse.json({ success: false, error: 'Product weight is required' }, { status: 400 });
    }
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) {
      return NextResponse.json({ success: false, error: 'Valid price is required' }, { status: 400 });
    }
    body.price = price;
    const product = await upsertProduct(body);
    return NextResponse.json({ success: true, product });
  } catch (e) {
    console.error('product create failed:', e);
    return NextResponse.json({ success: false, error: 'Failed to save product' }, { status: 500 });
  }
}
