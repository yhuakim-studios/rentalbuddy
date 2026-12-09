import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import type {
  InitializeArgs,
  InitializeResult,
  PaymentProvider,
  VerifyResult,
} from './provider';

const BASE = 'https://api.paystack.co';

async function paystackFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.paystackSecretKey}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => null)) as
    | { status?: boolean; message?: string; data?: unknown }
    | null;
  if (!res.ok || !body?.status) {
    throw new Error(`Paystack ${path} failed: ${body?.message ?? res.statusText}`);
  }
  return body.data as Record<string, unknown>;
}

export const paystackProvider: PaymentProvider = {
  name: 'paystack',
  isLive: true,

  async initialize(args: InitializeArgs): Promise<InitializeResult> {
    const data = await paystackFetch('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        reference: args.reference,
        amount: args.amountKobo,
        email: args.email,
        currency: 'NGN',
        callback_url: args.callbackUrl,
        metadata: args.metadata,
        ...(args.subaccount ? { subaccount: args.subaccount } : {}),
      }),
    });
    return {
      reference: String(data.reference ?? args.reference),
      authorizationUrl: String(data.authorization_url),
    };
  },

  async verify(reference: string): Promise<VerifyResult> {
    const data = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`);
    const status = String(data.status);
    return {
      status: status === 'success' ? 'success' : status === 'abandoned' ? 'pending' : 'failed',
      amountKobo: Number(data.amount ?? 0),
      reference: String(data.reference ?? reference),
      raw: data,
    };
  },

  verifyWebhook(rawBody: string, signature: string | null): boolean {
    if (!signature) return false;
    const expected = createHmac('sha512', env.paystackSecretKey).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  },
};
