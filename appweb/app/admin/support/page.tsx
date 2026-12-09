"use client";

import { useState } from "react";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService } from "@/services/admin-panel.service";

export default function AdminSupportPage() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setNotice("");
    try {
      await adminPanelService.createNotification({ title, body: message, type: "SUPPORT", link: "/admin/support" });
      setTitle("");
      setMessage("");
      setNotice("Solicitud registrada.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "No se pudo registrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Soporte" sub="Centro de ayuda y solicitudes internas" />
      {notice && <p className="admin-products-notice">{notice}</p>}
      <div className="product-form-layout">
        <div className="card product-form-section">
          <h4>Nueva solicitud</h4>
          <label className="form-field">Asunto<input className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="form-field">Mensaje<textarea className="field-input field-textarea" value={message} onChange={(e) => setMessage(e.target.value)} /></label>
          <button className="btn btn-primary" disabled={busy || !title.trim()} onClick={() => void submit()}>Enviar</button>
        </div>
        <div className="card product-form-section"><h4>Ayuda rápida</h4><p className="muted">Productos, pedidos, inventario, pagos, marketing, reportes y configuración están disponibles en el panel.</p><p className="muted">Si una integración externa muestra “No configurado”, revisa las variables de entorno en el servidor; los secretos no se editan aquí.</p></div>
      </div>
    </section>
  );
}
