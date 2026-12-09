"use client";

import { useEffect, useState } from "react";
import { ApiState } from "@/components/ApiState";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService } from "@/services/admin-panel.service";
import {
  formatCOP,
  ORDER_STATUS_LABELS as STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  translateStatus,
} from "@/services/format";
import { listProducts } from "@/services/products.service";
import { ordersService } from "@/services/orders.service";
import { adminService } from "@/services/admin.service";
import type { ApiOrder, ApiProduct } from "@/types/api";

const STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
const PAYMENT_STATUSES = ["PENDING", "APPROVED", "DECLINED", "CANCELLED", "REFUNDED"];

type ManualLine = { productId: string; quantity: number };
type CustomerLite = { id: string; email?: string; firstName?: string | null; lastName?: string | null };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [customers, setCustomers] = useState<CustomerLite[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<{ code: string; displayName: string; isActive: boolean }[]>([]);
  const [showManual, setShowManual] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<ApiOrder | null>(null);
  const [orderStatus, setOrderStatus] = useState("PENDING");
  const [reason, setReason] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");

  const [customerType, setCustomerType] = useState<"registered" | "guest">("guest");
  const [userId, setUserId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("WOMPI");
  const [discountCode, setDiscountCode] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<ManualLine[]>([{ productId: "", quantity: 1 }]);

  const activePaymentMethods = paymentMethods.filter((m) => m.isActive);

  async function reload() {
    setStatus("loading");
    setError("");
    try {
      const params: Record<string, string | number> = { page, limit: 30 };
      if (query.trim()) params.q = query.trim();
      if (statusFilter) params.status = statusFilter;
      if (paymentFilter) params.paymentStatus = paymentFilter;
      if (sourceFilter) params.source = sourceFilter;
      const result = await ordersService.list(params);
      setOrders(result.data);
      setPages(result.meta.pages);
      setTotal(result.meta.total);
      setStatus(result.data.length ? "success" : "empty");
    } catch (e) {
      setError(errorMessage(e, "Error cargando pedidos"));
      setStatus("error");
    }
  }

  async function loadSupportData() {
    const [productResult, customerResult, methodResult] = await Promise.allSettled([
      listProducts({ limit: 100, page: 1 }),
      adminService.customers({ limit: 100 }),
      adminPanelService.listPaymentMethods(),
    ]);
    if (productResult.status === "fulfilled") setProducts(productResult.value.data);
    if (customerResult.status === "fulfilled") setCustomers((customerResult.value.data ?? []) as CustomerLite[]);
    if (methodResult.status === "fulfilled") setPaymentMethods(methodResult.value);
  }

  useEffect(() => {
    void reload();
  }, [page, statusFilter, paymentFilter, sourceFilter]);

  useEffect(() => {
    void loadSupportData();
  }, []);

  async function createManual() {
    setBusy(true);
    setNotice("");
    try {
      await ordersService.createManual({
        userId: customerType === "registered" ? userId : undefined,
        customerName: customerType === "guest" ? customerName : undefined,
        customerEmail: customerType === "guest" ? customerEmail : undefined,
        customerPhone: customerType === "guest" ? customerPhone : undefined,
        items: lines.filter((line) => line.productId).map((line) => ({ productId: line.productId, quantity: Number(line.quantity) || 1 })),
        shippingAddress: address || city ? { address, city } : undefined,
        discountCode: discountCode.trim() || undefined,
        paymentMethod,
        notes: notes.trim() || undefined,
      });
      setShowManual(false);
      setNotice("Pedido creado.");
      setCustomerName("");
      setCustomerEmail("");
      setCustomerPhone("");
      setAddress("");
      setCity("");
      setDiscountCode("");
      setNotes("");
      setLines([{ productId: "", quantity: 1 }]);
      await reload();
    } catch (e) {
      setNotice(errorMessage(e, "No se pudo crear el pedido."));
    } finally {
      setBusy(false);
    }
  }

  async function openOrder(order: ApiOrder) {
    setBusy(true);
    try {
      const detail = await ordersService.get(order.id);
      setSelectedOrder(detail);
      setOrderStatus(detail.status);
      setTrackingNumber(detail.trackingNumber ?? "");
      setCarrier(detail.carrier ?? "");
      setReason("");
    } catch (e) {
      setNotice(errorMessage(e, "No se pudo cargar el pedido."));
    } finally {
      setBusy(false);
    }
  }

  async function applyStatus() {
    if (!selectedOrder) return;
    setBusy(true);
    try {
      const updated = await ordersService.updateStatus(selectedOrder.id, orderStatus, { reason, trackingNumber, carrier });
      setSelectedOrder(updated);
      setNotice("Estado actualizado.");
      await reload();
    } catch (e) {
      setNotice(errorMessage(e, "No se pudo actualizar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Pedidos" sub="Consultar, crear y cambiar estado" />
      <div className="product-form-actions" style={{ marginBottom: "1rem" }}>
        <button className="btn btn-primary" onClick={() => setShowManual((v) => !v)}>Nuevo pedido</button>
        <button className="btn btn-outline" onClick={() => void reload()}>Recargar</button>
      </div>
      {notice && <p className="admin-products-notice">{notice}</p>}

      {showManual && (
        <div className="card" style={{ padding: "1rem", marginBottom: "1rem" }}>
          <h3>Crear pedido manual</h3>
          <div className="product-form-row">
            <label className="form-field">
              Cliente
              <select className="field-input" value={customerType} onChange={(e) => setCustomerType(e.target.value as "registered" | "guest")}>
                <option value="guest">Invitado</option>
                <option value="registered">Cliente registrado</option>
              </select>
            </label>
            {customerType === "registered" ? (
              <label className="form-field">
                Cliente registrado
                <select className="field-input" value={userId} onChange={(e) => setUserId(e.target.value)} required>
                  <option value="">Selecciona...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{[c.firstName, c.lastName].filter(Boolean).join(" ") || c.email || c.id}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="form-field">
                Nombre
                <input className="field-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </label>
            )}
          </div>
          {customerType === "guest" && (
            <div className="product-form-row">
              <label className="form-field">Correo<input className="field-input" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} /></label>
              <label className="form-field">Teléfono<input className="field-input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} /></label>
            </div>
          )}
          {lines.map((line, index) => (
            <div className="product-form-row" key={index}>
              <label className="form-field">
                Producto
                <select className="field-input" value={line.productId} onChange={(e) => setLines(lines.map((x, i) => i === index ? { ...x, productId: e.target.value } : x))}>
                  <option value="">Selecciona...</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} · Stock {p.stock} · {formatCOP(Number(p.price))}</option>)}
                </select>
              </label>
              <label className="form-field">
                Cantidad
                <input className="field-input" type="number" min="1" value={line.quantity} onChange={(e) => setLines(lines.map((x, i) => i === index ? { ...x, quantity: Number(e.target.value) } : x))} />
              </label>
              <button className="btn btn-ghost" type="button" onClick={() => setLines(lines.filter((_, i) => i !== index))}>Quitar</button>
            </div>
          ))}
          <button className="btn btn-outline" type="button" onClick={() => setLines([...lines, { productId: "", quantity: 1 }])}>Agregar producto</button>
          <div className="product-form-row">
            <label className="form-field">Dirección<input className="field-input" value={address} onChange={(e) => setAddress(e.target.value)} /></label>
            <label className="form-field">Ciudad<input className="field-input" value={city} onChange={(e) => setCity(e.target.value)} /></label>
          </div>
          <div className="product-form-row">
            <label className="form-field">
              Método de pago
              <select className="field-input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                {(activePaymentMethods.length ? activePaymentMethods : [{ code: "WOMPI", displayName: "Wompi" }]).map((m) => <option key={m.code} value={m.code}>{m.displayName}</option>)}
              </select>
            </label>
            <label className="form-field">Cupón<input className="field-input" value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} /></label>
          </div>
          <label className="form-field">Notas<textarea className="field-input field-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <div className="product-form-actions">
            <button className="btn btn-primary" disabled={busy || !lines.some((x) => x.productId)} onClick={() => void createManual()}>Crear pedido</button>
            <button className="btn btn-ghost" onClick={() => setShowManual(false)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="card" style={{ padding: "1rem", marginBottom: "1rem" }}>
        <div className="product-form-row">
          <input className="field-input" placeholder="Buscar número, cliente, correo o teléfono" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { setPage(1); void reload(); } }} />
          <select className="field-input" value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}>
            <option value="">Todos los estados</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div className="product-form-row">
          <select className="field-input" value={paymentFilter} onChange={(e) => { setPage(1); setPaymentFilter(e.target.value); }}>
            <option value="">Todo pago</option>
            {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{translateStatus(s, PAYMENT_STATUS_LABELS)}</option>)}
          </select>
          <select className="field-input" value={sourceFilter} onChange={(e) => { setPage(1); setSourceFilter(e.target.value); }}>
            <option value="">Todo origen</option>
            <option value="WEB">Web</option>
            <option value="MANUAL">Manual</option>
          </select>
        </div>
      </div>

      <ApiState status={status as never} error={error} emptyText="Sin pedidos." onRetry={reload} />
      {orders.length > 0 && (
        <div className="card" style={{ overflowX: "auto" }}>
          <p className="muted">{total} pedidos</p>
          <table className="table">
            <thead><tr><th>Número</th><th>Cliente</th><th>Origen</th><th>Total</th><th>Pago</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>{order.orderNumber}</td>
                  <td>{order.customerName ?? order.customerEmail ?? order.userId ?? "Cliente"}</td>
                  <td>{order.source === "MANUAL" ? "Manual" : "Web"}</td>
                  <td>{formatCOP(Number(order.total))}</td>
                  <td>{translateStatus(order.paymentStatus, PAYMENT_STATUS_LABELS)}</td>
                  <td>
                    <select value={order.status} onChange={(e) => void ordersService.updateStatus(order.id, e.target.value).then(reload)} disabled={busy}>
                      {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                    </select>
                  </td>
                  <td><button className="btn btn-ghost" onClick={() => void openOrder(order)}>Detalle</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="product-form-actions">
            <button className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
            <span>{page} / {pages}</span>
            <button className="btn btn-outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Siguiente</button>
          </div>
        </div>
      )}

      {selectedOrder && (
        <div className="product-modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div className="product-modal card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "800px", width: "90%" }}>
            <div className="product-modal-header"><h3>Pedido {selectedOrder.orderNumber}</h3><button className="btn btn-ghost" onClick={() => setSelectedOrder(null)}>Cerrar</button></div>
            <p>{selectedOrder.customerName ?? "Cliente"} · {selectedOrder.customerEmail ?? ""} · {selectedOrder.customerPhone ?? ""}</p>
            <p>Método: {translateStatus(selectedOrder.paymentMethod, PAYMENT_METHOD_LABELS)} · Pago: {translateStatus(selectedOrder.paymentStatus, PAYMENT_STATUS_LABELS)} · Cupón: {selectedOrder.couponCode ?? "—"}</p>
            <table className="table"><thead><tr><th>Producto</th><th>SKU</th><th>Precio</th><th>Cant.</th><th>Subtotal</th></tr></thead><tbody>{(selectedOrder.items ?? []).map((item) => <tr key={item.id}><td>{item.productName}</td><td>{item.sku}</td><td>{formatCOP(Number(item.unitPrice))}</td><td>{item.quantity}</td><td>{formatCOP(Number(item.subtotal))}</td></tr>)}</tbody></table>
            <p>Subtotal {formatCOP(Number(selectedOrder.subtotal))} · Envío {formatCOP(Number(selectedOrder.shippingCost))} · Descuento {formatCOP(Number(selectedOrder.discount))} · <strong>Total {formatCOP(Number(selectedOrder.total))}</strong></p>
            {selectedOrder.notes && <p className="muted">Notas: {selectedOrder.notes}</p>}
            <div className="product-form-row">
              <label className="form-field">Estado<select className="field-input" value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></label>
              <label className="form-field">Motivo<input className="field-input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            </div>
            <div className="product-form-row">
              <label className="form-field">Transportadora<input className="field-input" value={carrier} onChange={(e) => setCarrier(e.target.value)} /></label>
              <label className="form-field">Guía<input className="field-input" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} /></label>
            </div>
            <button className="btn btn-primary" disabled={busy || orderStatus === selectedOrder.status} onClick={() => void applyStatus()}>Cambiar estado</button>
            <h4>Historial</h4>
            <ul>{(selectedOrder.history ?? []).map((h) => <li key={h.id}>{h.fromStatus ? translateStatus(h.fromStatus, STATUS_LABELS) : "Inicio"} → {translateStatus(h.toStatus, STATUS_LABELS)}{h.reason ? ` · ${h.reason}` : ""}</li>)}</ul>
          </div>
        </div>
      )}
    </section>
  );
}
