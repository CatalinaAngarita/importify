"use client";

import { useEffect, useState } from "react";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService, type AdminPayment, type PaymentMethod } from "@/services/admin-panel.service";
import { formatCOP, PAYMENT_METHOD_LABELS, PAYMENT_PROVIDER_STATUS_LABELS, translateStatus } from "@/services/format";
import { ordersService } from "@/services/orders.service";
import type { ApiOrder } from "@/types/api";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [system, setSystem] = useState({ emailConfigured: false, wompiConfigured: false, wompiEventsConfigured: false, nodeEnv: "" });
  const [status, setStatus] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [orderId, setOrderId] = useState("");
  const [methodCode, setMethodCode] = useState("CASH_ON_DELIVERY");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newInstructions, setNewInstructions] = useState("");

  async function reload() {
    const params: Record<string, string> = {};
    if (status) params.status = status;
    if (methodFilter) params.method = methodFilter;
    const [paymentData, methodData, orderData, statusData] = await Promise.all([
      adminPanelService.listPayments(params),
      adminPanelService.listPaymentMethods(),
      ordersService.list({ limit: 100 }),
      adminPanelService.systemStatus(),
    ]);
    setPayments(paymentData);
    setMethods(methodData);
    setOrders(orderData.data);
    setSystem(statusData);
  }

  useEffect(() => { void reload();   }, [status, methodFilter]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNotice("");
    try { await action(); await reload(); setNotice(message); } catch (e) { setNotice(errorMessage(e, "Error en pagos.")); } finally { setBusy(false); }
  }

  const selectedOrder = orders.find((o) => o.id === orderId);
  const availableManualMethods = methods.filter((m) => m.isActive && m.code !== "WOMPI");
  const paymentCounts = payments.reduce<Record<string, number>>((acc, p) => { acc[p.status] = (acc[p.status] ?? 0) + 1; return acc; }, {});

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Pagos" sub="Resumen, transacciones y métodos disponibles" />
      {notice && <p className="admin-products-notice">{notice}</p>}

      <div className="product-toggle-grid" style={{ marginBottom: "1rem" }}>
        <div className="product-toggle"><span><strong>Wompi</strong><small>{system.wompiConfigured ? "Credenciales configuradas" : "Credenciales pendientes"} · {system.wompiEventsConfigured ? "Webhook OK" : "Webhook pendiente"}</small></span></div>
        <div className="product-toggle"><span><strong>Correo</strong><small>{system.emailConfigured ? "SMTP configurado" : "SMTP no configurado"}</small></span></div>
        <div className="product-toggle"><span><strong>Transacciones</strong><small>{payments.length} registradas</small></span></div>
      </div>

      <div className="product-form-layout">
        <div className="card product-form-section">
          <h4>Registrar pago manual</h4>
          <label className="form-field">Pedido<select className="field-input" value={orderId} onChange={(e) => { setOrderId(e.target.value); const order = orders.find((o) => o.id === e.target.value); if (order) setAmount(String(Number(order.total))); }}><option value="">Selecciona pedido...</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.orderNumber} · {formatCOP(Number(o.total))} · {translateStatus(o.paymentStatus, PAYMENT_PROVIDER_STATUS_LABELS)}</option>)}</select></label>
          <div className="product-form-row">
            <label className="form-field">Método<select className="field-input" value={methodCode} onChange={(e) => setMethodCode(e.target.value)}>{availableManualMethods.length ? availableManualMethods.map((m) => <option key={m.code} value={m.code}>{m.displayName}</option>) : <option value="CASH_ON_DELIVERY">Contraentrega</option>}</select></label>
            <label className="form-field">Monto<input className="field-input" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          </div>
          {selectedOrder && <p className="muted">Total pedido: {formatCOP(Number(selectedOrder.total))}</p>}
          <div className="product-form-row"><label className="form-field">Referencia<input className="field-input" value={reference} onChange={(e) => setReference(e.target.value)} /></label><label className="form-field">Nota<input className="field-input" value={note} onChange={(e) => setNote(e.target.value)} /></label></div>
          <button className="btn btn-primary" disabled={busy || !orderId || !amount} onClick={() => void run(() => adminPanelService.registerManualPayment({ orderId, methodCode, amount: Number(amount), reference, note }), "Pago registrado.")}>Registrar pago</button>
        </div>

        <div className="card product-form-section">
          <h4>Métodos de pago</h4>
          {methods.map((method) => <div className="product-toggle" key={method.id}><span><strong>{method.displayName}</strong><small>{method.code} · {method.provider} · {method.isActive ? "Activo" : "Inactivo"}</small></span><button className="btn btn-ghost" disabled={busy} onClick={() => void run(() => adminPanelService.updatePaymentMethod(method.id, { isActive: !method.isActive }), "Método actualizado.")}>{method.isActive ? "Desactivar" : "Activar"}</button></div>)}
          <h4>Instrucciones visibles</h4>
          {methods.map((method) => <label className="form-field" key={`instructions-${method.id}`}>{method.displayName}<textarea className="field-input field-textarea" value={method.instructions ?? ""} onChange={(e) => setMethods(methods.map((m) => m.id === method.id ? { ...m, instructions: e.target.value } : m))} /><button className="btn btn-outline" onClick={() => void run(() => adminPanelService.updatePaymentMethod(method.id, { instructions: method.instructions ?? "" }), "Instrucciones guardadas.")}>Guardar</button></label>)}
        </div>
      </div>

      <div className="card product-form-section" style={{ marginTop: "1rem" }}>
        <h4>Agregar método</h4>
        <div className="product-form-row"><label className="form-field">Código<input className="field-input" value={newCode} onChange={(e) => setNewCode(e.target.value)} /></label><label className="form-field">Nombre<input className="field-input" value={newName} onChange={(e) => setNewName(e.target.value)} /></label></div>
        <label className="form-field">Instrucciones<input className="field-input" value={newInstructions} onChange={(e) => setNewInstructions(e.target.value)} /></label>
        <button className="btn btn-outline" disabled={busy || !newCode || !newName} onClick={() => void run(() => adminPanelService.createPaymentMethod({ code: newCode, provider: "MANUAL", displayName: newName, instructions: newInstructions, isActive: true }), "Método agregado.")}>Agregar</button>
      </div>

      <div className="card" style={{ overflowX: "auto", marginTop: "1rem" }}>
        <div className="product-form-row"><select className="field-input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todo estado</option>{["PENDING", "APPROVED", "DECLINED", "VOIDED", "ERROR"].map((s) => <option key={s} value={s}>{translateStatus(s, PAYMENT_PROVIDER_STATUS_LABELS)}</option>)}</select><select className="field-input" value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}><option value="">Todo método</option>{methods.map((m) => <option key={m.code} value={m.code}>{m.displayName}</option>)}</select></div>
        <p className="muted">Por estado: {Object.entries(paymentCounts).map(([k, v]) => `${translateStatus(k, PAYMENT_PROVIDER_STATUS_LABELS)} ${v}`).join(" · ") || "sin datos"}</p>
        <table className="table"><thead><tr><th>Referencia</th><th>Pedido</th><th>Monto</th><th>Método</th><th>Estado</th><th>Correo</th></tr></thead><tbody>{payments.length === 0 ? <tr><td colSpan={6}>Sin pagos.</td></tr> : payments.map((payment) => { const order = orders.find((o) => o.id === payment.orderId); return <tr key={payment.id}><td>{payment.reference}</td><td>{order?.orderNumber ?? payment.orderId}</td><td>{formatCOP(payment.amountCents / 100)}</td><td>{translateStatus(payment.paymentMethodType, PAYMENT_METHOD_LABELS)}</td><td>{translateStatus(payment.status, PAYMENT_PROVIDER_STATUS_LABELS)}</td><td>{payment.customerEmail ?? "—"}</td></tr>; })}</tbody></table>
      </div>
    </section>
  );
}
