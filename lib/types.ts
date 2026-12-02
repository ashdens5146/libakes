export type WeightGrams = 250 | 500 | 1000;
export type DeliveryMethod = 'pickup' | 'porter' | 'direct_drop';
export type PaymentMethod = 'upi' | 'cash';
export type PaymentStatus = 'unpaid' | 'paid';
export type OrderStatus = 'pending' | 'accepted' | 'baking' | 'baked' | 'out_for_delivery' | 'delivered' | 'cancelled';
export interface ProductVariant { id: string; weightGrams: WeightGrams; pricePaise: number | null; isAvailable?: boolean; }
export interface Product { id: string; name: string; description: string; imageUrl: string; active: boolean; seasonal: boolean; variants: ProductVariant[]; }
export interface User { id: string; name: string; email: string; role: 'admin' | 'customer'; }
export interface BakerySettings { bakeryName: string; upiId: string; upiPayee: string; pickupAddress: string; leadTimeDays: number; deliveryFeePaise: number; }
export interface OrderItem { productId: string; variantId: string; productName: string; weightGrams: number; quantity: number; unitPricePaise: number; }
export interface OrderEvent { id: string; message: string; createdAt: string; }
export interface Order { id: string; reference: string; userId: string | null; name: string; email: string; phone: string; address: string; deliveryDate: string; deliveryMethod: DeliveryMethod; paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; transactionId: string; status: OrderStatus; notes: string; subtotalPaise: number; deliveryFeePaise: number; totalPaise: number; items: OrderItem[]; events: OrderEvent[]; createdAt: string; }
export interface CreateOrderInput { name: string; email: string; phone: string; address: string; deliveryDate: string; deliveryMethod: DeliveryMethod; paymentMethod: PaymentMethod; transactionId: string; notes: string; items: { variantId: string; quantity: number }[]; idempotencyKey: string; expectedTotalPaise: number; }
