// GET    /api/chat/conversations      — list caller's conversations (auth required)
// DELETE /api/chat/conversations      — delete ALL caller's conversations (auth required)
// Guests get 401; unverifiable sessions get 503 (never silently treated as guest).
// customer_id always comes from the verified session token.

export const runtime = 'nodejs';

import { getCustomerSession, customerSessionToken } from '@/lib/auth';
import { listConversations, deleteAllConversations } from '@/lib/chatStore';

export async function GET(request: Request) {
  const session = await getCustomerSession(customerSessionToken(request));
  if (session.status === 'none') {
    return Response.json({ success: false, error: 'Not authenticated' }, { status: 401 });
  }
  if (session.status === 'unavailable') {
    return Response.json({ success: false, error: 'Session verification temporarily unavailable' }, { status: 503 });
  }
  try {
    const conversations = await listConversations(session.uuid);
    return Response.json({ success: true, conversations });
  } catch (e) {
    console.error('chat conversations list failed:', e instanceof Error ? e.message : e);
    return Response.json({ success: false, error: 'History unavailable' }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const session = await getCustomerSession(customerSessionToken(request));
  if (session.status === 'none') {
    return Response.json({ success: false, error: 'Not authenticated' }, { status: 401 });
  }
  if (session.status === 'unavailable') {
    return Response.json({ success: false, error: 'Session verification temporarily unavailable' }, { status: 503 });
  }
  try {
    const deleted = await deleteAllConversations(session.uuid);
    return Response.json({ success: true, deleted });
  } catch (e) {
    console.error('chat conversations delete-all failed:', e instanceof Error ? e.message : e);
    return Response.json({ success: false, error: 'Delete failed' }, { status: 500 });
  }
}
