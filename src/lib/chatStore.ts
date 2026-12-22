// Server-side conversation store for Fruity AI.
// All functions take the VERIFIED customer uuid from the session token —
// never a client-supplied id. Service role bypasses RLS; ownership is
// enforced here by always filtering on customer_id.

import { createServiceClient } from '@/lib/supabase/admin';

export interface StoredConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

const MAX_TITLE_LEN = 80;
const MAX_CONTENT_LEN = 4000;
const MAX_MESSAGES_PER_CONVERSATION = 200;

function db() {
  return createServiceClient();
}

function toConv(r: Record<string, unknown>): StoredConversation {
  return {
    id: r.id as string,
    title: (r.title as string) || 'New conversation',
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

function toMsg(r: Record<string, unknown>): StoredMessage {
  return {
    id: r.id as string,
    role: r.role as 'user' | 'assistant',
    content: r.content as string,
    createdAt: r.created_at as string,
  };
}

export async function listConversations(customerUuid: string): Promise<StoredConversation[]> {
  const { data, error } = await db()
    .from('chat_conversations')
    .select('id, title, created_at, updated_at')
    .eq('customer_id', customerUuid)
    .order('updated_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []).map(toConv);
}

/** Returns the conversation only if it belongs to customerUuid, else null. */
export async function getConversation(
  customerUuid: string,
  conversationId: string
): Promise<StoredConversation | null> {
  const { data, error } = await db()
    .from('chat_conversations')
    .select('id, title, created_at, updated_at')
    .eq('id', conversationId)
    .eq('customer_id', customerUuid)
    .maybeSingle();
  if (error) throw error;
  return data ? toConv(data) : null;
}

export async function getMessages(
  customerUuid: string,
  conversationId: string
): Promise<StoredMessage[]> {
  const conv = await getConversation(customerUuid, conversationId);
  if (!conv) return [];
  const { data, error } = await db()
    .from('chat_messages')
    .select('id, role, content, created_at')
    .eq('conversation_id', conversationId)
    .eq('customer_id', customerUuid)
    .order('created_at', { ascending: true })
    .limit(MAX_MESSAGES_PER_CONVERSATION);
  if (error) throw error;
  return (data || []).map(toMsg);
}

export async function createConversation(customerUuid: string, firstMessage?: string): Promise<StoredConversation> {
  const title = (firstMessage || 'New conversation')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TITLE_LEN) || 'New conversation';
  const { data, error } = await db()
    .from('chat_conversations')
    .insert({ customer_id: customerUuid, title })
    .select('id, title, created_at, updated_at')
    .single();
  if (error) throw error;
  return toConv(data);
}

/** Append a message; verifies conversation ownership first. Returns false if not owned. */
export async function appendMessage(
  customerUuid: string,
  conversationId: string,
  role: 'user' | 'assistant',
  content: string
): Promise<boolean> {
  const conv = await getConversation(customerUuid, conversationId);
  if (!conv) return false;
  const { error } = await db().from('chat_messages').insert({
    conversation_id: conversationId,
    customer_id: customerUuid,
    role,
    content: content.slice(0, MAX_CONTENT_LEN),
  });
  if (error) throw error;
  await db()
    .from('chat_conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId)
    .eq('customer_id', customerUuid);
  return true;
}

export async function deleteConversation(customerUuid: string, conversationId: string): Promise<boolean> {
  // delete messages first (defense in depth; FK cascade also covers it)
  await db().from('chat_messages').delete().eq('conversation_id', conversationId).eq('customer_id', customerUuid);
  const { data, error } = await db()
    .from('chat_conversations')
    .delete()
    .eq('id', conversationId)
    .eq('customer_id', customerUuid)
    .select('id');
  if (error) throw error;
  return (data || []).length > 0;
}

export async function deleteAllConversations(customerUuid: string): Promise<number> {
  await db().from('chat_messages').delete().eq('customer_id', customerUuid);
  const { data, error } = await db()
    .from('chat_conversations')
    .delete()
    .eq('customer_id', customerUuid)
    .select('id');
  if (error) throw error;
  return (data || []).length;
}
