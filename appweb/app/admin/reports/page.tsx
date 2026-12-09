"use client";

import { useEffect, useState } from "react";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService, type AdminReport } from "@/services/admin-panel.service";
import {
  formatCOP,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_PROVIDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  translateStatus,
} from "@/services/format";

const EMPTY_REPORT: AdminReport = {
  sales: 0,
  revenue: 0,
  ordersCount: 0,
  averageTicket: 0,
  ordersByStatus: {},
  ordersByPaymentStatus: {},
  paymentsByStatus: {},
  paymentsByMethod: [],
  topProducts: [],
  newCustomers: 0,
  totalProducts: 0,
  inStock: 0,
  outOfStock: 0,
  activeProducts: 0,
  lowStock: [],
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function Bars({ title, data, labels = {} }: { title: string; data: Record<string, number>; labels?: Record<string, string> }) {
  const entries = Object.entries(data);
  const max = Math.max(1, ...entries.map(([, value]) => value));
  return <div className="card product-form-section"><h4>{title}</h4>{entries.length === 0 ? <p className="muted">Sin datos.</p> : entries.map(([label, value]) => <div key={label} style={{ marginBottom: "0.75rem" }}><div style={{ display: "flex", justifyContent: "space-between" }}><span>{translateStatus(label, labels, "No identificado")}</span><strong>{value}</strong></div><div style={{ background: "#eef0f7", borderRadius: "999px", height: "8px", overflow: "hidden" }}><div style={{ width: `${Math.round((value / max) * 100)}%`, background: "#5b5bef", height: "100%" }} /></div></div>)}</div>;
}

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(","), ...rows.map((row) => headers.map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AdminReportsPage() {
  const [report, setReport] = useState<AdminReport>(EMPTY_REPORT);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload() {
    setBusy(true);
    setNotice("");
    try { setReport(await adminPanelService.reports(from, to)); } catch (e) { setNotice(errorMessage(e, "Error cargando reportes.")); } finally { setBusy(false); }
  }

  useEffect(() => { void reload(); }, []);

  const totalInventory = report.totalProducts;
  const cancelled = report.ordersByStatus.CANCELLED ?? 0;
  const delivered = report.ordersByStatus.DELIVERED ?? 0;
  const conversion = report.ordersCount > 0 ? Math.round((delivered / report.ordersCount) * 100) : 0;

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Reportes" sub="Analítica y monitoreo del negocio" />
      {notice && <p className="form-error">{notice}</p>}
      <div className="card product-form-section">
        <div className="product-form-row"><label className="form-field">Desde<input className="field-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="form-field">Hasta<input className="field-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
        <div className="product-form-actions"><button className="btn btn-primary" disabled={busy} onClick={() => void reload()}>Filtrar</button><button className="btn btn-outline" onClick={() => downloadCsv("reportes-pedidos.csv", Object.entries(report.ordersByStatus).map(([status, count]) => ({ status, count })))}>Exportar CSV</button><button className="btn btn-ghost" onClick={() => downloadCsv("reportes-productos.csv", report.topProducts)}>Top productos CSV</button></div>
      </div>

      <div className="product-toggle-grid" style={{ margin: "1rem 0" }}>
        <div className="product-toggle"><span><strong>Ventas</strong><small>{formatCOP(report.sales)}</small></span></div>
        <div className="product-toggle"><span><strong>Pedidos</strong><small>{report.ordersCount}</small></span></div>
        <div className="product-toggle"><span><strong>Ticket promedio</strong><small>{formatCOP(report.averageTicket)}</small></span></div>
        <div className="product-toggle"><span><strong>Clientes nuevos</strong><small>{report.newCustomers}</small></span></div>
        <div className="product-toggle"><span><strong>Productos</strong><small>{totalInventory} total · {report.inStock} con stock</small></span></div>
        <div className="product-toggle"><span><strong>Agotados / cancelados</strong><small>{report.outOfStock} · {cancelled}</small></span></div>
        <div className="product-toggle"><span><strong>Productos activos</strong><small>{report.activeProducts}</small></span></div>
        <div className="product-toggle"><span><strong>Entrega</strong><small>{conversion}% del período</small></span></div>
      </div>

      <div className="product-form-layout"><Bars title="Pedidos por estado" data={report.ordersByStatus} labels={ORDER_STATUS_LABELS} /><Bars title="Pedidos por pago" data={report.ordersByPaymentStatus} labels={PAYMENT_STATUS_LABELS} /></div>
      <div className="product-form-layout"><Bars title="Pagos por estado" data={report.paymentsByStatus} labels={PAYMENT_PROVIDER_STATUS_LABELS} /><div className="card product-form-section"><h4>Pagos por método</h4>{report.paymentsByMethod.length === 0 ? <p className="muted">Sin pagos.</p> : report.paymentsByMethod.map((p) => <p key={p.method}>{p.method === "Sin método" ? p.method : translateStatus(p.method, PAYMENT_METHOD_LABELS, "No identificado")}: <strong>{p.count}</strong></p>)}</div></div>

      <div className="card" style={{ marginTop: "1rem", overflowX: "auto" }}><h4>Top productos</h4><table className="table"><thead><tr><th>Producto</th><th>SKU</th><th>Unidades</th><th>Ingresos</th></tr></thead><tbody>{report.topProducts.length === 0 ? <tr><td colSpan={4}>Sin datos.</td></tr> : report.topProducts.map((p) => <tr key={p.sku}><td>{p.productName}</td><td>{p.sku}</td><td>{p.quantity}</td><td>{formatCOP(p.revenue)}</td></tr>)}</tbody></table></div>

      <div className="card" style={{ marginTop: "1rem", overflowX: "auto" }}><h4>Stock bajo</h4><table className="table"><thead><tr><th>Producto</th><th>SKU</th><th>Stock</th></tr></thead><tbody>{report.lowStock.length === 0 ? <tr><td colSpan={3}>Sin productos con stock bajo.</td></tr> : report.lowStock.map((p) => <tr key={p.id}><td>{p.name}</td><td>{p.sku}</td><td>{p.stock}</td></tr>)}</tbody></table></div>
    </section>
  );
}
