export interface InitializeArgs {
  reference: string;
  amountKobo: number;
  email: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
  subaccount?: string | null;
}

export interface InitializeResult {
  reference: string;
  authorizationUrl: string;
}

export interface VerifyResult {
  status: 'success' | 'failed' | 'pending';
  amountKobo: number;
  reference: string;
  raw: unknown;
}

export interface PaymentProvider {
  readonly name: string;
  /** True when real money moves. The dev provider returns false. */
  readonly isLive: boolean;
  initialize(args: InitializeArgs): Promise<InitializeResult>;
  /** Server-side truth. Never trust a browser redirect. */
  verify(reference: string): Promise<VerifyResult>;
  /** Constant-time check of the provider's webhook signature. */
  verifyWebhook(rawBody: string, signature: string | null): boolean;
}
