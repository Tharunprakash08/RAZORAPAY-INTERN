import Razorpay from 'razorpay';
import crypto from 'crypto';

export class RazorpayService {
  private client: Razorpay | null = null;
  private keyId: string;
  private keySecret: string;

  constructor() {
    this.keyId = process.env.RAZORPAY_KEY_ID || '';
    this.keySecret = process.env.RAZORPAY_KEY_SECRET || '';

    // Initialize only if keys are present
    if (this.keyId && this.keySecret) {
      try {
        this.client = new Razorpay({
          key_id: this.keyId,
          key_secret: this.keySecret
        });
      } catch (err) {
        console.error('Failed to initialize Razorpay SDK:', err);
      }
    }
  }

  // Check if Razorpay keys are configured
  isConfigured(): boolean {
    return !!this.client;
  }

  // Retrieve payment details
  async getPayment(paymentId: string): Promise<any> {
    if (!this.client) {
      throw new Error('Razorpay SDK not configured.');
    }
    return this.client.payments.fetch(paymentId);
  }

  // Retrieve order details
  async getOrder(orderId: string): Promise<any> {
    if (!this.client) {
      throw new Error('Razorpay SDK not configured.');
    }
    return this.client.orders.fetch(orderId);
  }

  // Test credential connection by querying a list of payments
  async testConnection(): Promise<boolean> {
    if (!this.client) return false;
    try {
      // Query 1 payment with limit 1 as a connection health check
      await this.client.payments.all({ count: 1 });
      return true;
    } catch (err) {
      console.error('Razorpay Connection Check failed:', err);
      return false;
    }
  }

  // Native HMAC-SHA256 signature verification matching Razorpay security guidelines
  static verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
    if (!signature || !secret) return false;
    try {
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');
      return expectedSignature === signature;
    } catch (err) {
      console.error('Signature verification error:', err);
      return false;
    }
  }
}
