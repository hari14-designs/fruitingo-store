// GET    /api/chat/conversations/[id] — fetch one conversation + messages (owner only)
// DELETE /api/chat/conversations/[id] — delete one conversation (owner only)
// Guests get 401; unverifiable sessions get 503.

export const runtime = 'nodejs';

import { getCustomerSession, customerSessionToken } from '@/lib/auth';
import { getConversation, getMessages, deleteConversation } from '@/lib/chatStore';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function owner(request: Request) {
  return getCustomerSession(customerSessionToken(request));
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await owner(request);
  if (session.status === 'none') {
    return Response.json({ success: false, error: 'Not authenticated' }, { status: 401 });
  }
  if (session.status === 'unavailable') {
    return Response.json({ success: false, error: 'Session verification temporarily unavailable' }, { status: 503 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ success: false, error: 'Invalid id' }, { status: 400 });
  try {
    const conversation = await getConversation(session.uuid, id);
    if (!conversation) return Response.json({ success: false, error: 'Not found' }, { status: 404 });
    const messages = await getMessages(session.uuid, id);
    return Response.json({ success: true, conversation, messages });
  } catch (e) {
    console.error('chat conversation get failed:', e instanceof Error ? e.message : e);
    return Response.json({ success: false, error: 'Unavailable' }, { status: 503 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await owner(request);
  if (session.status === 'none') {
    return Response.json({ success: false, error: 'Not authenticated' }, { status: 401 });
  }
  if (session.status === 'unavailable') {
    return Response.json({ success: false, error: 'Session verification temporarily unavailable' }, { status: 503 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ success: false, error: 'Invalid id' }, { status: 400 });
  try {
    const deleted = await deleteConversation(session.uuid, id);
    if (!deleted) return Response.json({ success: false, error: 'Not found' }, { status: 404 });
    return Response.json({ success: true });
  } catch (e) {
    console.error('chat conversation delete failed:', e instanceof Error ? e.message : e);
    return Response.json({ success: false, error: 'Delete failed' }, { status: 500 });
  }
}
