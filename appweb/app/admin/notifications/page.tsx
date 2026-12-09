"use client";

import { useEffect, useState } from "react";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService, type AdminNotification, type NotificationDelivery } from "@/services/admin-panel.service";

const TYPES = ["ORDER", "PAYMENT", "LOW_STOCK", "PROMOTION", "MARKETING", "SYSTEM", "INFO", "SUPPORT"];

const TYPE_LABELS: Record<string, string> = {
  ORDER: "Pedido",
  PAYMENT: "Pago",
  LOW_STOCK: "Stock bajo",
  PROMOTION: "Promoción",
  MARKETING: "Marketing",
  SYSTEM: "Sistema",
  INFO: "Información",
  SUPPORT: "Soporte",
};

const DELIVERY_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendiente",
  SENT: "Enviado",
  FAILED: "Fallido",
  SKIPPED: "Omitido",
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [deliveries, setDeliveries] = useState<NotificationDelivery[]>([]);
  const [preferences, setPreferences] = useState<Record<string, boolean>>({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState("INFO");
  const [link, setLink] = useState("");
  const [channel, setChannel] = useState<"IN_APP" | "EMAIL">("IN_APP");
  const [recipientEmail, setRecipientEmail] = useState("");

  async function reload() {
    const params: Record<string, string> = {};
    if (unreadOnly) params.unread = "true";
    if (filter) params.type = filter;
    const [list, count, deliveryList, preferenceData] = await Promise.all([
      adminPanelService.listNotifications(params),
      adminPanelService.unreadCount(),
      adminPanelService.listDeliveries(),
      adminPanelService.listPreferences(),
    ]);
    setNotifications(list);
    setUnreadCount(count.count);
    setDeliveries(deliveryList);
    setPreferences(preferenceData);
  }

  useEffect(() => { void reload();   }, [filter, unreadOnly]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNotice("");
    try { await action(); await reload(); setNotice(message); } catch (e) { setNotice(errorMessage(e, "Error en notificaciones.")); } finally { setBusy(false); }
  }

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Notificaciones" sub="Centro de notificaciones internas y correo" />
      {notice && <p className="admin-products-notice">{notice}</p>}

      <div className="product-form-layout">
        <div className="card product-form-section">
          <h4>Crear notificación</h4>
          <label className="form-field">Título<input className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="form-field">Mensaje<textarea className="field-input field-textarea" value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <div className="product-form-row"><label className="form-field">Tipo<select className="field-input" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t] ?? "Otro"}</option>)}</select></label><label className="form-field">Canal<select className="field-input" value={channel} onChange={(e) => setChannel(e.target.value as "IN_APP" | "EMAIL")}><option value="IN_APP">Interna</option><option value="EMAIL">Correo</option></select></label></div>
          <div className="product-form-row"><label className="form-field">Enlace<input className="field-input" value={link} onChange={(e) => setLink(e.target.value)} /></label>{channel === "EMAIL" && <label className="form-field">Correo destino<input className="field-input" type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} /></label>}</div>
          <button className="btn btn-primary" disabled={busy || !title.trim()} onClick={() => void run(() => adminPanelService.createNotification({ title, body, type, link, channel, recipientEmail }), "Notificación creada.")}>Crear</button>
        </div>

        <div className="card product-form-section">
          <h4>Estado</h4>
          <p className="muted">{unreadCount} sin leer</p>
          <button className="btn btn-outline" onClick={() => void run(() => adminPanelService.markAllRead(), "Todo marcado como leído.")}>Marcar todas leídas</button>
          <h4>Preferencias</h4>
          {[["inAppEnabled", "Internas"], ["emailEnabled", "Correo"], ["orderUpdates", "Pedidos"], ["payments", "Pagos"], ["lowStock", "Stock"], ["promotions", "Promociones"]].map(([key, label]) => <label className="product-import-check" key={key}><input type="checkbox" checked={Boolean(preferences[key])} onChange={(e) => setPreferences({ ...preferences, [key]: e.target.checked })} /> {label}</label>)}
          <button className="btn btn-outline" onClick={() => void run(() => adminPanelService.updatePreferences({
            inAppEnabled: Boolean(preferences.inAppEnabled),
            emailEnabled: Boolean(preferences.emailEnabled),
            orderUpdates: Boolean(preferences.orderUpdates),
            payments: Boolean(preferences.payments),
            lowStock: Boolean(preferences.lowStock),
            promotions: Boolean(preferences.promotions),
          }), "Preferencias guardadas.")}>Guardar preferencias</button>
        </div>
      </div>

      <div className="card" style={{ marginTop: "1rem" }}>
        <div className="product-form-row"><select className="field-input" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Todo tipo</option>{TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t] ?? "Otro"}</option>)}</select><label className="product-import-check"><input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} /> Solo no leídas</label><button className="btn btn-outline" onClick={() => void reload()}>Recargar</button></div>
        <div className="product-table-container">
          <table className="table"><thead><tr><th></th><th>Tipo</th><th>Título</th><th>Mensaje</th><th>Canal</th><th>Acciones</th></tr></thead><tbody>{notifications.length === 0 ? <tr><td colSpan={6}>Sin notificaciones.</td></tr> : notifications.map((n) => <tr key={n.id} className={n.readAt ? "" : "is-dirty"}><td>{n.readAt ? "Leída" : "Nueva"}</td><td>{TYPE_LABELS[n.type] ?? "Otro"}</td><td>{n.title}</td><td>{n.body ?? "—"}{n.link ? <><br /><a href={n.link}>{n.link}</a></> : null}</td><td>{n.channel === "EMAIL" ? "Correo" : "Interna"}</td><td>{!n.readAt && <button className="btn btn-ghost" onClick={() => void run(() => adminPanelService.markRead(n.id), "Marcada como leída.")}>Leída</button>}</td></tr>)}</tbody></table>
        </div>
      </div>

      <div className="card" style={{ marginTop: "1rem" }}>
        <h4>Entregas</h4>
        <table className="table"><thead><tr><th>Canal</th><th>Destino</th><th>Estado</th><th>Error</th><th>Reintento</th></tr></thead><tbody>{deliveries.length === 0 ? <tr><td colSpan={5}>Sin entregas.</td></tr> : deliveries.map((delivery) => <tr key={delivery.id}><td>{delivery.channel === "EMAIL" ? "Correo" : "Interna"}</td><td>{delivery.recipient ?? "—"}</td><td>{DELIVERY_STATUS_LABELS[delivery.status] ?? "No identificado"}</td><td>{delivery.error ?? "—"}</td><td>{delivery.channel === "EMAIL" && delivery.status !== "SENT" ? <button className="btn btn-ghost" onClick={() => void run(() => adminPanelService.retryDelivery(delivery.id), "Reintento procesado.")}>Reintentar</button> : null}</td></tr>)}</tbody></table>
      </div>
    </section>
  );
}
