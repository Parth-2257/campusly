import crypto from 'node:crypto';
import { AppError } from '../../utils/AppError.js';

export interface CreateOrderInput {
  amountPaise: number;
  currency: 'INR';
  receiptRef: string;
  notes?: Record<string, string>;
}

export interface CreateOrderOutput {
  provider: 'razorpay' | 'mock';
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string | null;
  isTestMode: true;
  /** Only populated in mock mode so the test checkout UI can simulate a signed gateway callback */
  mockTestPayload?: {
    paymentId: string;
    signature: string;
  };
}

export interface PaymentProvider {
  readonly name: 'razorpay' | 'mock';
  createOrder(input: CreateOrderInput): Promise<CreateOrderOutput>;
  verifySignature(orderId: string, paymentId: string, signature: string): boolean;
}

export function computeHmacSha256(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function safeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export class RazorpayTestProvider implements PaymentProvider {
  public readonly name = 'razorpay' as const;
  private readonly keyId: string;
  private readonly keySecret: string;

  constructor(keyId: string, keySecret: string) {
    if (!keyId.startsWith('rzp_test_')) {
      throw new AppError(
        'Only Razorpay TEST MODE keys (rzp_test_*) are permitted in Campusly',
        500,
        'PAYMENT_LIVE_KEY_BLOCKED',
      );
    }
    this.keyId = keyId;
    this.keySecret = keySecret;
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderOutput> {
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receiptRef.slice(0, 40),
        notes: input.notes ?? {},
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new AppError(
        `Razorpay test order creation failed (${response.status}): ${errBody.slice(0, 160)}`,
        502,
        'PAYMENT_GATEWAY_ERROR',
      );
    }

    const data = (await response.json()) as { id: string; amount: number; currency: string };
    return {
      provider: 'razorpay',
      orderId: data.id,
      amountPaise: data.amount,
      currency: 'INR',
      keyId: this.keyId,
      isTestMode: true,
    };
  }

  verifySignature(orderId: string, paymentId: string, signature: string): boolean {
    const expected = computeHmacSha256(`${orderId}|${paymentId}`, this.keySecret);
    return safeCompareHex(expected, signature);
  }
}

export class MockPaymentProvider implements PaymentProvider {
  public readonly name = 'mock' as const;
  private readonly secret: string;

  constructor(secret?: string) {
    const configured = secret?.trim() || process.env.FEE_MOCK_PAYMENT_SECRET?.trim();
    if (!configured && process.env.NODE_ENV === 'production') {
      throw new AppError(
        'FEE_MOCK_PAYMENT_SECRET must be configured in production when Razorpay keys are not set',
        500,
        'SERVER_CONFIG_ERROR',
      );
    }
    this.secret = configured || 'campusly_test_mock_payment_secret_dev_only';
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderOutput> {
    const rand = crypto.randomBytes(6).toString('hex');
    const orderId = `order_mock_${Date.now()}_${rand}`;
    const paymentId = `pay_mock_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const signature = computeHmacSha256(`${orderId}|${paymentId}`, this.secret);

    return {
      provider: 'mock',
      orderId,
      amountPaise: input.amountPaise,
      currency: 'INR',
      keyId: null,
      isTestMode: true,
      mockTestPayload: {
        paymentId,
        signature,
      },
    };
  }

  verifySignature(orderId: string, paymentId: string, signature: string): boolean {
    const expected = computeHmacSha256(`${orderId}|${paymentId}`, this.secret);
    return safeCompareHex(expected, signature);
  }
}

export function getPaymentProvider(): PaymentProvider {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (keyId && keySecret) {
    return new RazorpayTestProvider(keyId, keySecret);
  }
  return new MockPaymentProvider();
}
