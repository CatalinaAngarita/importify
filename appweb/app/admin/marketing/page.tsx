"use client";

import { useEffect, useState } from "react";
import { SectionTitle } from "@/components/SectionTitle";
import { adminPanelService, type Campaign, type Coupon, type MarketingIdea } from "@/services/admin-panel.service";

type Tab = "campaigns" | "coupons" | "ideas";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function AdminMarketingPage() {
  const [tab, setTab] = useState<Tab>("campaigns");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [ideas, setIdeas] = useState<MarketingIdea[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [campaignName, setCampaignName] = useState("");
  const [campaignType, setCampaignType] = useState("DISCOUNT");
  const [campaignStatus, setCampaignStatus] = useState("DRAFT");
  const [campaignDescription, setCampaignDescription] = useState("");
  const [campaignStartsAt, setCampaignStartsAt] = useState("");
  const [campaignEndsAt, setCampaignEndsAt] = useState("");
  const [campaignBudget, setCampaignBudget] = useState("");

  const [couponCode, setCouponCode] = useState("");
  const [couponName, setCouponName] = useState("");
  const [couponType, setCouponType] = useState("PERCENT");
  const [couponValue, setCouponValue] = useState("0");
  const [couponMinSubtotal, setCouponMinSubtotal] = useState("0");
  const [couponMaxDiscount, setCouponMaxDiscount] = useState("");
  const [couponStartsAt, setCouponStartsAt] = useState("");
  const [couponEndsAt, setCouponEndsAt] = useState("");
  const [couponUsageLimit, setCouponUsageLimit] = useState("");
  const [couponPerUserLimit, setCouponPerUserLimit] = useState("");
  const [validateCode, setValidateCode] = useState("");
  const [validateSubtotal, setValidateSubtotal] = useState("0");
  const [validationResult, setValidationResult] = useState("");

  const [ideaTitle, setIdeaTitle] = useState("");
  const [ideaDescription, setIdeaDescription] = useState("");
  const [ideaPriority, setIdeaPriority] = useState("MEDIUM");

  async function reload() {
    const [campaignData, couponData, ideaData] = await Promise.all([
      adminPanelService.listCampaigns(),
      adminPanelService.listCoupons(),
      adminPanelService.listIdeas(),
    ]);
    setCampaigns(campaignData);
    setCoupons(couponData);
    setIdeas(ideaData);
  }

  useEffect(() => { void reload(); }, []);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNotice("");
    try { await action(); await reload(); setNotice(message); } catch (e) { setNotice(errorMessage(e, "Error en marketing.")); } finally { setBusy(false); }
  }

  return (
    <section className="admin-panel-page">
      <SectionTitle title="Marketing" sub="Campañas, promociones y automatizaciones" />
      {notice && <p className="admin-products-notice">{notice}</p>}
      <div className="product-form-actions" style={{ marginBottom: "1rem" }}>
        {(["campaigns", "coupons", "ideas"] as Tab[]).map((name) => <button key={name} className={tab === name ? "btn btn-primary" : "btn btn-outline"} onClick={() => setTab(name)}>{name === "campaigns" ? "Campañas" : name === "coupons" ? "Cupones" : "Ideas"}</button>)}
      </div>

      {tab === "campaigns" && (
        <div className="product-form-layout">
          <div className="card product-form-section">
            <h4>Nueva campaña / propuesta</h4>
            <label className="form-field">Nombre<input className="field-input" value={campaignName} onChange={(e) => setCampaignName(e.target.value)} /></label>
            <div className="product-form-row">
              <label className="form-field">Tipo<input className="field-input" value={campaignType} onChange={(e) => setCampaignType(e.target.value)} /></label>
              <label className="form-field">Estado<select className="field-input" value={campaignStatus} onChange={(e) => setCampaignStatus(e.target.value)}><option value="DRAFT">Borrador</option><option value="ACTIVE">Activa</option><option value="PAUSED">Pausada</option><option value="ENDED">Finalizada</option></select></label>
            </div>
            <label className="form-field">Descripción<textarea className="field-input field-textarea" value={campaignDescription} onChange={(e) => setCampaignDescription(e.target.value)} /></label>
            <div className="product-form-row"><label className="form-field">Inicio<input className="field-input" type="datetime-local" value={campaignStartsAt} onChange={(e) => setCampaignStartsAt(e.target.value)} /></label><label className="form-field">Fin<input className="field-input" type="datetime-local" value={campaignEndsAt} onChange={(e) => setCampaignEndsAt(e.target.value)} /></label></div>
            <label className="form-field">Presupuesto<input className="field-input" type="number" min="0" value={campaignBudget} onChange={(e) => setCampaignBudget(e.target.value)} /></label>
            <button className="btn btn-primary" disabled={busy || !campaignName.trim()} onClick={() => void run(() => adminPanelService.createCampaign({ name: campaignName, type: campaignType, status: campaignStatus, description: campaignDescription, startsAt: campaignStartsAt || undefined, endsAt: campaignEndsAt || undefined, budget: campaignBudget ? Number(campaignBudget) : undefined }), "Campaña creada.")}>Crear campaña</button>
          </div>
          <div className="card product-form-section"><h4>Campañas activas y borradores</h4>{campaigns.length === 0 ? <p className="muted">No hay campañas.</p> : campaigns.map((c) => <div className="product-toggle" key={c.id}><span><strong>{c.name}</strong><small>{c.type} · {c.status}</small></span><button className="btn btn-ghost" onClick={() => void run(() => adminPanelService.updateCampaign(c.id, { status: c.status === "ACTIVE" ? "PAUSED" : "ACTIVE" }), "Campaña actualizada.")}>{c.status === "ACTIVE" ? "Pausar" : "Activar"}</button><button className="btn btn-ghost btn-danger" onClick={() => void run(() => adminPanelService.removeCampaign(c.id), "Campaña eliminada.")}>Eliminar</button></div>)}</div>
        </div>
      )}

      {tab === "coupons" && (
        <div className="product-form-layout">
          <div className="card product-form-section">
            <h4>Nuevo cupón</h4>
            <div className="product-form-row"><label className="form-field">Código<input className="field-input" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} /></label><label className="form-field">Nombre<input className="field-input" value={couponName} onChange={(e) => setCouponName(e.target.value)} /></label></div>
            <div className="product-form-row"><label className="form-field">Tipo<select className="field-input" value={couponType} onChange={(e) => setCouponType(e.target.value)}><option value="PERCENT">Porcentaje</option><option value="FIXED">Monto fijo</option><option value="FREE_SHIPPING">Envío gratis</option></select></label><label className="form-field">Valor<input className="field-input" type="number" min="0" value={couponValue} onChange={(e) => setCouponValue(e.target.value)} /></label></div>
            <div className="product-form-row"><label className="form-field">Compra mínima<input className="field-input" type="number" min="0" value={couponMinSubtotal} onChange={(e) => setCouponMinSubtotal(e.target.value)} /></label><label className="form-field">Descuento máximo<input className="field-input" type="number" min="0" value={couponMaxDiscount} onChange={(e) => setCouponMaxDiscount(e.target.value)} /></label></div>
            <div className="product-form-row"><label className="form-field">Inicio<input className="field-input" type="datetime-local" value={couponStartsAt} onChange={(e) => setCouponStartsAt(e.target.value)} /></label><label className="form-field">Fin<input className="field-input" type="datetime-local" value={couponEndsAt} onChange={(e) => setCouponEndsAt(e.target.value)} /></label></div>
            <div className="product-form-row"><label className="form-field">Límite global<input className="field-input" type="number" min="1" value={couponUsageLimit} onChange={(e) => setCouponUsageLimit(e.target.value)} /></label><label className="form-field">Límite por usuario<input className="field-input" type="number" min="1" value={couponPerUserLimit} onChange={(e) => setCouponPerUserLimit(e.target.value)} /></label></div>
            <button className="btn btn-primary" disabled={busy || !couponCode.trim() || !couponName.trim()} onClick={() => void run(() => adminPanelService.createCoupon({ code: couponCode, name: couponName, type: couponType, value: Number(couponValue) || 0, minSubtotal: Number(couponMinSubtotal) || 0, maxDiscount: couponMaxDiscount ? Number(couponMaxDiscount) : undefined, startsAt: couponStartsAt || undefined, endsAt: couponEndsAt || undefined, usageLimit: couponUsageLimit ? Number(couponUsageLimit) : undefined, perUserLimit: couponPerUserLimit ? Number(couponPerUserLimit) : undefined }), "Cupón creado.")}>Crear cupón</button>
          </div>
          <div className="card product-form-section">
            <h4>Cupones</h4>
            {coupons.map((c) => <div className="product-toggle" key={c.id}><span><strong>{c.code}</strong><small>{c.name} · {c.type} · {c.value} · {c.isActive ? "Activo" : "Inactivo"}</small></span><button className="btn btn-ghost" onClick={() => void run(() => adminPanelService.updateCoupon(c.id, { isActive: !c.isActive }), "Cupón actualizado.")}>{c.isActive ? "Desactivar" : "Activar"}</button><button className="btn btn-ghost btn-danger" onClick={() => void run(() => adminPanelService.removeCoupon(c.id), "Cupón eliminado.")}>Eliminar</button></div>)}
            <h4>Validar cupón</h4>
            <input className="field-input" value={validateCode} onChange={(e) => setValidateCode(e.target.value)} placeholder="Código" />
            <input className="field-input" type="number" value={validateSubtotal} onChange={(e) => setValidateSubtotal(e.target.value)} placeholder="Subtotal" />
            <button className="btn btn-outline" onClick={() => void adminPanelService.validateCoupon(validateCode, Number(validateSubtotal) || 0).then((r) => setValidationResult(`Válido. Descuento ${r.discountAmount}${r.freeShipping ? " + envío gratis" : ""}`)).catch((e) => setValidationResult(errorMessage(e, "No válido")))}>Validar</button>
            {validationResult && <p className="muted">{validationResult}</p>}
          </div>
        </div>
      )}

      {tab === "ideas" && (
        <div className="product-form-layout">
          <div className="card product-form-section">
            <h4>Nueva idea / propuesta</h4>
            <label className="form-field">Título<input className="field-input" value={ideaTitle} onChange={(e) => setIdeaTitle(e.target.value)} /></label>
            <label className="form-field">Descripción<textarea className="field-input field-textarea" value={ideaDescription} onChange={(e) => setIdeaDescription(e.target.value)} /></label>
            <label className="form-field">Prioridad<select className="field-input" value={ideaPriority} onChange={(e) => setIdeaPriority(e.target.value)}><option value="LOW">Baja</option><option value="MEDIUM">Media</option><option value="HIGH">Alta</option></select></label>
            <button className="btn btn-primary" disabled={busy || !ideaTitle.trim()} onClick={() => void run(() => adminPanelService.createIdea({ title: ideaTitle, description: ideaDescription, priority: ideaPriority }), "Idea guardada.")}>Guardar idea</button>
          </div>
          <div className="card product-form-section"><h4>Backlog</h4>{ideas.length === 0 ? <p className="muted">No hay ideas.</p> : ideas.map((idea) => <div className="product-toggle" key={idea.id}><span><strong>{idea.title}</strong><small>{idea.status} · {idea.priority}</small></span><button className="btn btn-ghost" onClick={() => void run(() => adminPanelService.updateIdea(idea.id, { status: idea.status === "DONE" ? "IDEA" : "DONE" }), "Idea actualizada.")}>{idea.status === "DONE" ? "Reabrir" : "Completar"}</button><button className="btn btn-ghost" onClick={() => void run(() => adminPanelService.convertIdeaToCampaign(idea.id), "Idea convertida.")}>Convertir</button><button className="btn btn-ghost btn-danger" onClick={() => void run(() => adminPanelService.removeIdea(idea.id), "Idea eliminada.")}>Eliminar</button></div>)}</div>
        </div>
      )}
    </section>
  );
}
