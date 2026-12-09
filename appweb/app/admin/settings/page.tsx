"use client";

import { useEffect, useState } from "react";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService, type AdminSetting, type PaymentMethod } from "@/services/admin-panel.service";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

const GROUPS = [
  { title: "Tienda y envíos", keys: ["store.free_shipping_threshold", "store.shipping_flat", "store.currency"] },
  { title: "Inventario", keys: ["inventory.low_stock_threshold"] },
  { title: "Notificaciones", keys: ["notifications.in_app_enabled", "notifications.email_enabled", "notifications.order_updates", "notifications.payments", "notifications.low_stock", "notifications.promotions"] },
  { title: "Marketing", keys: ["marketing.default_status"] },
];

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSetting[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [system, setSystem] = useState({ emailConfigured: false, wompiConfigured: false, wompiEventsConfigured: false, nodeEnv: "" });
  const [audit, setAudit] = useState<{ id: string; settingKey: string; createdAt?: string }[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload() {
    const [settingData, methodData, systemData, auditData] = await Promise.all([
      adminPanelService.listSettings(),
      adminPanelService.listPaymentMethods(),
      adminPanelService.systemStatus(),
      apiGetAudit(),
    ]);
    setSettings(settingData);
    setMethods(methodData);
    setSystem(systemData);
    setAudit(auditData);
  }

  async function apiGetAudit() {
    return adminPanelService.listSettingsAudit();
  }

  useEffect(() => { void reload(); }, []);

  async function save(key: string) {
    const setting = settings.find((s) => s.key === key);
    if (!setting) return;
    setBusy(true);
    setNotice("");
    try { await adminPanelService.updateSettings([{ key, value: setting.value }]); await reload(); setNotice("Configuración guardada."); } catch (e) { setNotice(errorMessage(e, "No se pudo guardar.")); } finally { setBusy(false); }
  }

  function updateValue(key: string, value: unknown) {
    setSettings((prev) => prev.map((s) => s.key === key ? { ...s, value } : s));
  }

  async function updateMethod(id: string, data: Partial<PaymentMethod>) {
    setBusy(true);
    try { await adminPanelService.updatePaymentMethod(id, data); await reload(); setNotice("Método actualizado."); } catch (e) { setNotice(errorMessage(e, "No se pudo actualizar.")); } finally { setBusy(false); }
  }

  function renderSetting(setting: AdminSetting) {
    const id = `setting-${setting.key}`;
    if (setting.valueType === "boolean") {
      return <label className="product-import-check" key={setting.key} htmlFor={id}><input id={id} type="checkbox" checked={Boolean(setting.value)} onChange={(e) => updateValue(setting.key, e.target.checked)} /> {setting.description ?? setting.key}</label>;
    }
    return <label className="form-field" key={setting.key} htmlFor={id}>{setting.description ?? setting.key}<input id={id} className="field-input" type={setting.valueType === "number" ? "number" : "text"} value={String(setting.value ?? "")} onChange={(e) => updateValue(setting.key, setting.valueType === "number" ? Number(e.target.value) : e.target.value)} /></label>;
  }

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Configuración" sub="Configuración real de web, pagos, notificaciones y sistema" />
      {notice && <p className="admin-products-notice">{notice}</p>}

      <div className="product-form-layout">
        {GROUPS.map((group) => <div className="card product-form-section" key={group.title}><h4>{group.title}</h4>{group.keys.map((key) => { const setting = settings.find((s) => s.key === key); return setting ? <div key={key}>{renderSetting(setting)}<button className="btn btn-outline" disabled={busy} onClick={() => void save(key)}>Guardar</button></div> : null; })}</div>)}
      </div>

      <div className="card product-form-section" style={{ marginTop: "1rem" }}>
        <h4>Pagos disponibles</h4>
        {methods.map((method) => <div className="product-toggle" key={method.id}><span><strong>{method.displayName}</strong><small>{method.code}</small></span><button className="btn btn-ghost" disabled={busy} onClick={() => void updateMethod(method.id, { isActive: !method.isActive })}>{method.isActive ? "Desactivar" : "Activar"}</button></div>)}
        <p className="muted">Acceso directo a cupones y promociones está en Marketing.</p>
      </div>

      <div className="product-toggle-grid" style={{ marginTop: "1rem" }}>
        <div className="product-toggle"><span><strong>Wompi</strong><small>{system.wompiConfigured ? "Configurado" : "No configurado"}</small></span></div>
        <div className="product-toggle"><span><strong>Webhook Wompi</strong><small>{system.wompiEventsConfigured ? "Configurado" : "No configurado"}</small></span></div>
        <div className="product-toggle"><span><strong>SMTP / Correo</strong><small>{system.emailConfigured ? "Configurado" : "No configurado"}</small></span></div>
        <div className="product-toggle"><span><strong>Entorno</strong><small>{system.nodeEnv || "—"}</small></span></div>
      </div>

      <div className="card" style={{ marginTop: "1rem" }}><h4>Auditoría reciente</h4>{audit.length === 0 ? <p className="muted">Sin cambios registrados.</p> : <table className="table"><thead><tr><th>Clave</th><th>Fecha</th></tr></thead><tbody>{audit.map((a) => <tr key={a.id}><td>{a.settingKey}</td><td>{a.createdAt ? new Date(a.createdAt).toLocaleString("es-CO") : "—"}</td></tr>)}</tbody></table>}</div>
    </section>
  );
}
