// Port of netlify/functions/send-otp.js for the Next.js app router.
// Same API contract: POST { email, action: 'send' } | { email, action: 'verify', otp }
// Env vars: BREVO_API_KEY, FROM_EMAIL or ADMIN_EMAIL

export const runtime = 'nodejs';

const otpStore = new Map<string, { otp: string; attempts: number; expiresAt: number }>();
const OTP_TTL = 5 * 60 * 1000; // 5 minutes
const MAX_VERIFY_ATTEMPTS = 5;

function generateOTP(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const n = (bytes[0] << 24 | bytes[1] << 16 | bytes[2] << 8 | bytes[3]) >>> 0;
  return String(n % 900000 + 100000);
}

async function sendBrevoEmail(email: string, otp: string) {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.FROM_EMAIL || process.env.ADMIN_EMAIL;
  if (!apiKey || !fromEmail) {
    return { success: false, error: 'Email service not configured' };
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json', 'accept': 'application/json' },
    body: JSON.stringify({
      sender: { email: fromEmail, name: 'Fruitingo' },
      to: [{ email }],
      subject: 'Your Fruitingo Verification Code',
      htmlContent: `<p>Your verification code is: <strong>${otp}</strong></p><p>This code expires in 5 minutes.</p>`,
    }),
  });
  return res.ok ? { success: true } : { success: false, error: 'Email sending failed' };
}

export async function POST(request: Request) {
  try {
    const { email, action, otp } = await request.json();
    if (!email || !action) {
      return Response.json({ success: false, error: 'Missing email or action' }, { status: 400 });
    }

    if (action === 'send') {
      const code = generateOTP();
      otpStore.set(email, { otp: code, attempts: 0, expiresAt: Date.now() + OTP_TTL });
      const result = await sendBrevoEmail(email, code);
      return Response.json(result.success ? { success: true } : { success: false, error: result.error }, { status: result.success ? 200 : 500 });
    }

    if (action === 'verify') {
      const entry = otpStore.get(email);
      if (!entry || Date.now() > entry.expiresAt) {
        return Response.json({ success: false, error: 'OTP expired. Please request a new code.' });
      }
      if (otp === entry.otp) {
        otpStore.delete(email);
        return Response.json({ success: true });
      }
      entry.attempts += 1;
      otpStore.set(email, entry);
      if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
        otpStore.delete(email);
        return Response.json({ success: false, error: 'Maximum attempts reached. Request a new OTP.' });
      }
      return Response.json({ success: false, error: 'Invalid OTP', attemptsRemaining: MAX_VERIFY_ATTEMPTS - entry.attempts });
    }

    return Response.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch {
    return Response.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
