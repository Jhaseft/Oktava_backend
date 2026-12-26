/**
 * Forma del payload `order.created` que Oktava envía al sistema externo
 * (Restaurante_Oktava). Es un snapshot: nombres y precios ya resueltos, pensado
 * para que el otro sistema registre el pedido sin consultar el catálogo de Oktava.
 */
export interface OrderCreatedCustomer {
  firstName: string;
  lastName: string;
  phone: string | null;
}

export interface OrderCreatedAddress {
  label: string | null;
  direction: string | null;
  departament: string | null;
  reference: string | null;
  contact: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface OrderCreatedItemOption {
  optionName: string;
  extraPrice: number;
}

export interface OrderCreatedItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  selectedOptions: OrderCreatedItemOption[];
}

/** Método con el que se pagó/pagará el pedido, para que el receptor lo muestre. */
export type OrderCreatedPaymentMethod = 'CASH' | 'QR' | 'CARD';

export interface OrderCreatedPayment {
  /**
   * `true` = el pedido ya se pagó en la app (QR/Niubiz). El receptor lo marca
   * como pagado y no requiere cobro. `false` = aún no se pagó (retiro en local /
   * contra entrega): el receptor lo deja pendiente para cobrar en caja.
   */
  paid: boolean;
  /**
   * Método de pago real del pedido: `QR` (Baneco), `CARD` (Niubiz) o `CASH`
   * (efectivo en el local / contra entrega). El receptor lo mapea a su método de
   * cobro para no mostrar "Efectivo" en un pedido pagado por QR.
   */
  method: OrderCreatedPaymentMethod;
}

export interface OrderCreatedData {
  id: string;
  orderNumber: string;
  orderType: string;
  status: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  notes: string | null;
  payment: OrderCreatedPayment;
  customer: OrderCreatedCustomer;
  address: OrderCreatedAddress | null;
  items: OrderCreatedItem[];
  createdAt: string;
}
