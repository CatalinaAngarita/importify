export const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendiente",
  CONFIRMED: "Confirmado",
  PROCESSING: "Procesando",
  SHIPPED: "Enviado",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobado",
  DECLINED: "Rechazado",
  CANCELLED: "Cancelado",
  REFUNDED: "Reembolsado",
};

export const PAYMENT_PROVIDER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobado",
  DECLINED: "Rechazado",
  VOIDED: "Anulado",
  ERROR: "Error",
  CANCELLED: "Cancelado",
  REFUNDED: "Reembolsado",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  WOMPI: "Wompi",
  CASH_ON_DELIVERY: "Contraentrega",
  TRANSFER: "Transferencia",
  MANUAL: "Manual",
  CASH: "Efectivo",
  CREDIT_CARD: "Tarjeta",
  DEBIT_CARD: "Tarjeta débito",
  CARD: "Tarjeta",
  PSE: "PSE",
  NEQUI: "Nequi",
};

export function translateStatus(status: string | null | undefined, labels: Record<string, string>, fallback = "Desconocido") {
  if (!status) return "—";
  return labels[status] ?? fallback;
}

export function formatCOP(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCOPWithSuffix(value: number) {
  const n = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
  return `$ ${n} COP`;
}
