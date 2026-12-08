// Repository layer for Supabase access. Server-side only (service role).
// UI components must never import this file.

import { createServiceClient } from '@/lib/supabase/admin';
import type { Product, Order, Customer, Review, ContactMessage, NotificationRecord, Address } from '@/lib/types';

function db() {
  return createServiceClient();
}

// ---------- Products ----------
export async function listProducts(): Promise<Product[]> {
  const { data, error } = await db().from('products').select('*').eq('published', true).order('created_at');
  if (error) throw error;
  return (data || []).map(mapProduct);
}

export async function getProduct(id: string): Promise<Product | null> {
  const { data, error } = await db().from('products').select('*').or(`id.eq.${id},legacy_id.eq.${id}`).maybeSingle();
  if (error) throw error;
  return data ? mapProduct(data) : null;
}

export async function upsertProduct(p: Partial<Product> & { id?: string; legacy_id?: string }): Promise<Product> {
  const row = {
    legacy_id: p.id,
    name: p.name,
    price: p.price,
    strike_price: p.strikePrice ?? null,
    weight: p.weight,
    description: p.desc,
    nutrition: p.nutrition,
    image_url: p.image,
    rating: p.rating,
    reviews_count: p.reviewsCount,
    tag: p.tag,
    stock_status: p.stockStatus,
    stock_quantity: p.stockQuantity,
    nutrition_details: p.nutritionDetails ?? null,
    ingredients: p.ingredients,
    storage_instructions: p.storageInstructions,
    health_benefits: p.healthBenefits ?? null,
    published: true,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db().from('products').upsert(row, { onConflict: 'legacy_id' }).select().single();
  if (error) throw error;
  return mapProduct(data);
}

export async function deleteProduct(legacyId: string) {
  const { error } = await db().from('products').delete().eq('legacy_id', legacyId);
  if (error) throw error;
}

function mapProduct(r: Record<string, unknown>): Product {
  return {
    id: (r.legacy_id as string) || (r.id as string),
    name: r.name as string,
    price: Number(r.price),
    strikePrice: r.strike_price != null ? Number(r.strike_price) : null,
    weight: r.weight as string,
    desc: (r.description as string) || '',
    nutrition: (r.nutrition as string) || '',
    image: (r.image_url as string) || '',
    rating: r.rating != null ? Number(r.rating) : 0,
    reviewsCount: (r.reviews_count as number) || 0,
    tag: (r.tag as string) || undefined,
    stockStatus: (r.stock_status as string) || 'in-stock',
    stockQuantity: (r.stock_quantity as number) ?? 0,
    nutritionDetails: (r.nutrition_details as Product['nutritionDetails']) || undefined,
    ingredients: (r.ingredients as string) || '',
    storageInstructions: (r.storage_instructions as string) || '',
    healthBenefits: (r.health_benefits as string[]) || [],
  };
}

// ---------- Orders ----------
export interface NewOrderItem {
  productId: string | null;
  name: string;
  weight: string;
  price: number;
  qty: number;
}

export interface NewOrder {
  customerId: string | null; // uuid, null for guest checkout
  customer: { name: string; email: string; phone: string; address: string };
  items: NewOrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: string;
  status: string;
  idempotencyKey?: string | null;
}

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await db().from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((o) => mapOrderRow(o as Record<string, unknown>));
}

export function mapOrderRow(o: Record<string, unknown>): Order {
  return {
    orderId: o.order_id as string,
    date: o.created_at ? new Date(o.created_at as string).toLocaleString() : '',
    customer: {
      name: (o.customer_name as string) || '',
      email: (o.customer_email as string) || '',
      phone: (o.customer_phone as string) || '',
      address: (o.shipping_address as string) || '',
    },
    items: ((o.order_items as Record<string, unknown>[]) || []).map((i) => ({
      id: (i.product_id as string) || (i.id as string),
      name: i.name as string,
      price: Number(i.price),
      weight: (i.weight as string) || '',
      image: '',
      qty: (i.qty as number) || 1,
    })),
    subtotal: Number(o.subtotal),
    discount: Number(o.discount) || 0,
    total: Number(o.total),
    paymentMethod: (o.payment_method as string) || '',
    status: (o.status as string) || 'Pending (COD)',
  };
}

function randomOrderId() {
  return 'FR-' + String(Math.floor(100000 + Math.random() * 900000));
}

// Inserts order + items. Generates a unique FR-XXXXXX order id server-side,
// retrying on unique-violation. All money values must already be server-verified.
// Idempotent: a repeated call with the same idempotencyKey returns the original
// order instead of creating a duplicate.
export async function createOrder(order: NewOrder): Promise<Order> {
  const idemKey = order.idempotencyKey || null;

  // Idempotent replay: return the original order for a repeated key.
  if (idemKey) {
    const { data: existing } = await db().from('orders')
      .select('*, order_items(*)').eq('idempotency_key', idemKey).maybeSingle();
    if (existing) return mapOrderRow(existing as Record<string, unknown>);
  }

  let lastErr: unknown = null;
  let withIdemKey = !!idemKey;
  for (let attempt = 0; attempt < 5; attempt++) {
    const orderId = randomOrderId();
    const row: Record<string, unknown> = {
      order_id: orderId,
      customer_id: order.customerId,
      customer_name: order.customer.name,
      customer_email: order.customer.email,
      customer_phone: order.customer.phone,
      shipping_address: order.customer.address,
      subtotal: order.subtotal,
      discount: order.discount,
      total: order.total,
      payment_method: order.paymentMethod,
      status: order.status,
    };
    if (withIdemKey) row.idempotency_key = idemKey;

    const { data: ord, error } = await db().from('orders').insert(row).select('id').single();
    if (error) {
      const code = (error as { code?: string }).code;
      // Column missing (migration 0007 not applied yet): retry without the key.
      if (withIdemKey && (code === 'PGRST204' || code === '42703')) {
        withIdemKey = false;
        attempt--;
        continue;
      }
      if (code === '23505') {
        // Could be order_id collision OR idempotency_key collision.
        if (idemKey) {
          const { data: dup } = await db().from('orders')
            .select('*, order_items(*)').eq('idempotency_key', idemKey).maybeSingle();
          if (dup) return mapOrderRow(dup as Record<string, unknown>);
        }
        lastErr = error;
        continue; // new order_id and retry
      }
      throw error;
    }

    const items = order.items.map((i) => ({
      order_id: ord.id,
      product_id: i.productId,
      name: i.name,
      weight: i.weight,
      price: i.price,
      qty: i.qty,
    }));
    if (items.length) {
      const { error: itemErr } = await db().from('order_items').insert(items);
      if (itemErr) throw itemErr;
    }

    const { data: saved } = await db().from('orders').select('*, order_items(*)').eq('id', ord.id).single();
    return mapOrderRow(saved as Record<string, unknown>);
  }
  throw lastErr || new Error('Could not allocate order id');
}

// Atomic order placement via place_order() RPC (migration 0008): validates and
// decrements stock under row locks inside one transaction. Returns the saved
// Order, or null when the RPC does not exist yet (pre-migration fallback).
export async function placeOrderAtomic(input: {
  customerId: string | null;
  customer: { name: string; email: string; phone: string; address: string };
  items: { legacyId: string; qty: number }[];
  paymentMethod: string;
  status: string;
  discountPercent: number;
  idempotencyKey: string | null;
}): Promise<Order | null> {
  const { data: orderId, error } = await db().rpc('place_order', {
    p_customer: input.customerId,
    p_name: input.customer.name,
    p_email: input.customer.email,
    p_phone: input.customer.phone,
    p_address: input.customer.address,
    p_items: input.items.map((i) => ({ legacy_id: i.legacyId, qty: i.qty })),
    p_payment_method: input.paymentMethod,
    p_status: input.status,
    p_discount_percent: input.discountPercent,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) {
    const code = (error as { code?: string }).code;
    // Function not yet created — caller falls back to the non-atomic path.
    if (code === 'PGRST202' || code === '42883') return null;
    throw new Error((error as { message?: string }).message || 'Order placement failed');
  }
  const { data: ord } = await db().from('orders').select('*, order_items(*)')
    .eq('order_id', orderId as string).single();
  return ord ? mapOrderRow(ord as Record<string, unknown>) : null;
}

// Orders belonging to one customer uuid only.
export async function listCustomerOrders(customerUuid: string): Promise<Order[]> {
  const { data, error } = await db().from('orders').select('*, order_items(*)')
    .eq('customer_id', customerUuid).order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((o) => mapOrderRow(o as Record<string, unknown>));
}

// Total units a customer has purchased (for coupon eligibility).
export async function customerLifetimeQty(customerUuid: string): Promise<number> {
  const { data: ords, error } = await db().from('orders').select('id').eq('customer_id', customerUuid);
  if (error) throw error;
  const ids = (ords || []).map((o) => o.id as string);
  if (!ids.length) return 0;
  const { data: items, error: iErr } = await db().from('order_items').select('qty').in('order_id', ids);
  if (iErr) throw iErr;
  return (items || []).reduce((s, i) => s + ((i.qty as number) || 0), 0);
}

export async function updateOrderStatus(orderId: string, status: string) {
  const { error } = await db().from('orders').update({ status }).eq('order_id', orderId);
  if (error) throw error;
}

export async function deleteOrder(orderId: string) {
  const { error } = await db().from('orders').delete().eq('order_id', orderId);
  if (error) throw error;
}

// ---------- Customers ----------
export async function listCustomers(): Promise<Customer[]> {
  const { data, error } = await db().from('customers').select('*').order('created_at');
  if (error) throw error;
  return (data || []).map(mapCustomer);
}

export async function getCustomerByMobile(mobile: string): Promise<Customer | null> {
  const { data, error } = await db().from('customers').select('*').eq('mobile', mobile).maybeSingle();
  if (error) throw error;
  return data ? mapCustomer(data) : null;
}

export async function createCustomer(c: Omit<Customer, 'id'> & { password?: string }): Promise<Customer> {
  const { data, error } = await db().from('customers').insert({
    customer_id: c.customerId,
    user_id: c.userId,
    mobile: c.mobile,
    display_name: c.displayName,
    email: c.email || null,
    status: c.status || 'Active',
  }).select().single();
  if (error) throw error;
  return mapCustomer(data);
}

export async function updateCustomerStatus(customerId: string, status: 'Active' | 'Blocked') {
  const { error } = await db().from('customers').update({ status }).eq('customer_id', customerId);
  if (error) throw error;
}

export async function deleteCustomer(customerId: string) {
  const { error } = await db().from('customers').delete().eq('customer_id', customerId);
  if (error) throw error;
}

function mapCustomer(r: Record<string, unknown>): Customer {
  return {
    customerId: r.customer_id as string,
    userId: (r.user_id as string) || '',
    mobile: r.mobile as string,
    displayName: r.display_name as string,
    firstName: (r.first_name as string) || '',
    lastName: (r.last_name as string) || '',
    hasPassword: !!r.password_hash,
    email: (r.email as string) || '',
    gender: (r.gender as string) || '',
    dob: (r.dob as string) || '',
    joinedDate: r.created_at ? new Date(r.created_at as string).toLocaleDateString() : '',
    joinedTime: r.created_at ? new Date(r.created_at as string).toLocaleTimeString() : '',
    status: (r.status as string) || 'Active',
  };
}

// ---------- Reviews ----------
export async function listReviews(): Promise<Review[]> {
  const { data, error } = await db().from('reviews').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((r: Record<string, unknown>) => ({
    id: (r.legacy_id as string) || (r.id as string),
    name: r.name as string,
    role: (r.role as string) || '',
    rating: r.rating as number,
    text: r.text as string,
    avatar: (r.avatar as string) || '',
    pinned: !!r.pinned,
    createdAt: r.created_at ? new Date(r.created_at as string).getTime() : 0,
  }));
}

export async function createReview(review: Review) {
  const { error } = await db().from('reviews').insert({
    legacy_id: review.id,
    name: review.name,
    role: review.role,
    rating: review.rating,
    text: review.text,
    avatar: review.avatar,
    pinned: review.pinned,
  });
  if (error) throw error;
}

// ---------- Contact messages ----------
export async function listContactMessages(): Promise<ContactMessage[]> {
  const { data, error } = await db().from('contact_messages').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((m: Record<string, unknown>) => ({
    id: m.id as string,
    name: m.name as string,
    email: (m.email as string) || '',
    phone: (m.phone as string) || '',
    message: m.message as string,
    date: m.created_at ? new Date(m.created_at as string).toLocaleString() : '',
    status: (m.status as string) || 'New',
    createdAt: m.created_at ? new Date(m.created_at as string).getTime() : 0,
  }));
}

export async function createContactMessage(m: Omit<ContactMessage, 'id' | 'createdAt'>) {
  const { error } = await db().from('contact_messages').insert({
    name: m.name, email: m.email, phone: m.phone, message: m.message, status: m.status || 'New',
  });
  if (error) throw error;
}

// ---------- Addresses ----------
export async function listAddresses(customerUuid: string): Promise<Address[]> {
  const { data, error } = await db().from('customer_addresses').select('*').eq('customer_id', customerUuid);
  if (error) throw error;
  return (data || []).map((a: Record<string, unknown>) => ({
    name: a.name as string, phone: (a.phone as string) || '', street: (a.street as string) || '',
    city: (a.city as string) || '', district: (a.district as string) || '',
    state: (a.state as string) || '', pincode: (a.pincode as string) || '',
  }));
}
