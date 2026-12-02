// /api/products/[id] — PUT (admin update) | DELETE (admin)

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { createServiceClient } from '@/lib/supabase/admin';

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin(req))) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const body = await req.json();
    if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim())) {
      return NextResponse.json({ success: false, error: 'Product name cannot be empty' }, { status: 400 });
    }
    if (body.price !== undefined && (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0)) {
      return NextResponse.json({ success: false, error: 'Valid price is required' }, { status: 400 });
    }
    const supabase = createServiceClient();
    const { error } = await supabase.from('products').update({
      name: body.name, price: body.price, strike_price: body.strikePrice ?? null,
      weight: body.weight, description: body.desc, nutrition: body.nutrition,
      image_url: body.image, rating: body.rating, reviews_count: body.reviewsCount,
      tag: body.tag, stock_status: body.stockStatus, stock_quantity: body.stockQuantity,
      nutrition_details: body.nutritionDetails ?? null, ingredients: body.ingredients,
      storage_instructions: body.storageInstructions,
      health_benefits: body.healthBenefits ?? null, updated_at: new Date().toISOString(),
    }).eq('legacy_id', id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('product update failed:', e);
    return NextResponse.json({ success: false, error: 'Failed to update product' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin(req))) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from('products').delete().eq('legacy_id', id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('product delete failed:', e);
    return NextResponse.json({ success: false, error: 'Failed to delete product' }, { status: 500 });
  }
}
