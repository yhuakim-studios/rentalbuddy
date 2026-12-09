import 'server-only';
import { env } from '@/lib/env';
import { devProvider } from './dev';
import { paystackProvider } from './paystack';
import type { PaymentProvider } from './provider';

export function getPaymentProvider(): PaymentProvider {
  return env.paymentProvider === 'paystack' ? paystackProvider : devProvider;
}

export type { PaymentProvider } from './provider';
