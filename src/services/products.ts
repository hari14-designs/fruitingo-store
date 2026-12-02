// Client-side product API helpers — call the Next.js API routes.
// Safe to use in browser components; never exposes secrets.

import type { Product } from '@/lib/types';

export interface ApiResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function fetchProducts(): Promise<ApiResult<Product[]>> {
  try {
    const res = await fetch('/api/products', { cache: 'no-store' });
    const json = await res.json();
    if (!res.ok || !json.success) return { success: false, error: json.error || 'Failed to load products' };
    return { success: true, data: json.products as Product[] };
  } catch {
    return { success: false, error: 'Network error' };
  }
}

export async function createProduct(product: Product): Promise<ApiResult<Product>> {
  try {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product),
    });
    const json = await res.json();
    if (!res.ok || !json.success) return { success: false, error: json.error || 'Failed to create product' };
    return { success: true, data: json.product as Product };
  } catch {
    return { success: false, error: 'Network error' };
  }
}

export async function updateProduct(id: string, product: Product): Promise<ApiResult> {
  try {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product),
    });
    const json = await res.json();
    if (!res.ok || !json.success) return { success: false, error: json.error || 'Failed to update product' };
    return { success: true };
  } catch {
    return { success: false, error: 'Network error' };
  }
}

export async function deleteProduct(id: string): Promise<ApiResult> {
  try {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok || !json.success) return { success: false, error: json.error || 'Failed to delete product' };
    return { success: true };
  } catch {
    return { success: false, error: 'Network error' };
  }
}
