import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { Roles } from "../auth/decorators";
import { RolesGuard } from "../auth/roles.guard";
import { AdminPanelService } from "./admin-panel.service";
import {
  CreateCampaignDto,
  CreateCouponDto,
  CreateIdeaDto,
  CreateNotificationDto,
  CreatePaymentMethodDto,
  PaymentMethodUpdateDto,
  RegisterManualPaymentDto,
  UpdateCampaignDto,
  UpdateCouponDto,
  UpdateIdeaDto,
  UpdateNotificationPreferencesDto,
  UpdateSettingsDto,
} from "./admin-panel.dto";

const uuid = () => new ParseUUIDPipe({ version: "4" });

type AdminRequest = { user?: { id?: string; email?: string; role?: string } };

@UseGuards(RolesGuard)
@Roles("ADMIN", "SUPERADMIN")
@Controller("admin-panel")
export class AdminPanelController {
  constructor(private readonly panel: AdminPanelService) {}

  @Get("settings")
  settings() {
    return this.panel.listSettings();
  }

  @Patch("settings")
  updateSettings(@Body() dto: UpdateSettingsDto, @Req() req: AdminRequest) {
    return this.panel.updateSettings(dto.settings, req.user?.id);
  }

  @Get("settings/audit")
  settingsAudit() {
    return this.panel.listSettingsAudit();
  }

  @Get("system-status")
  systemStatus() {
    return {
      emailConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM),
      wompiConfigured: Boolean(process.env.WOMPI_PUBLIC_KEY && process.env.WOMPI_PRIVATE_KEY && process.env.WOMPI_INTEGRITY_SECRET),
      wompiEventsConfigured: Boolean(process.env.WOMPI_EVENTS_SECRET),
      nodeEnv: process.env.NODE_ENV ?? "development",
    };
  }

  @Get("payment-methods")
  paymentMethods() {
    return this.panel.listPaymentMethods();
  }

  @Post("payment-methods")
  createPaymentMethod(@Body() dto: CreatePaymentMethodDto) {
    return this.panel.createPaymentMethod(dto);
  }

  @Patch("payment-methods/:id")
  updatePaymentMethod(@Param("id", uuid()) id: string, @Body() dto: PaymentMethodUpdateDto) {
    return this.panel.updatePaymentMethod(id, dto);
  }

  @Get("payments")
  payments(@Query("status") status?: string, @Query("method") method?: string, @Query("orderId") orderId?: string) {
    return this.panel.listPayments({ status, method, orderId });
  }

  @Post("payments/manual")
  registerManualPayment(@Body() dto: RegisterManualPaymentDto) {
    return this.panel.registerManualPayment(dto);
  }

  @Get("marketing/campaigns")
  campaigns() {
    return this.panel.listCampaigns();
  }

  @Post("marketing/campaigns")
  createCampaign(@Body() dto: CreateCampaignDto, @Req() req: AdminRequest) {
    return this.panel.createCampaign(dto, req.user?.id);
  }

  @Patch("marketing/campaigns/:id")
  updateCampaign(@Param("id", uuid()) id: string, @Body() dto: UpdateCampaignDto) {
    return this.panel.updateCampaign(id, dto);
  }

  @Delete("marketing/campaigns/:id")
  removeCampaign(@Param("id", uuid()) id: string) {
    return this.panel.removeCampaign(id);
  }

  @Get("marketing/coupons")
  coupons() {
    return this.panel.listCoupons();
  }

  @Post("marketing/coupons")
  createCoupon(@Body() dto: CreateCouponDto) {
    return this.panel.createCoupon(dto);
  }

  @Patch("marketing/coupons/:id")
  updateCoupon(@Param("id", uuid()) id: string, @Body() dto: UpdateCouponDto) {
    return this.panel.updateCoupon(id, dto);
  }

  @Delete("marketing/coupons/:id")
  removeCoupon(@Param("id", uuid()) id: string) {
    return this.panel.removeCoupon(id);
  }

  @Get("marketing/coupons/validate")
  validateCoupon(@Query("code") code: string, @Query("subtotal") subtotal = "0", @Req() req: AdminRequest) {
    return this.panel.validateCoupon(code ?? "", Number(subtotal) || 0, req.user?.id);
  }

  @Get("marketing/ideas")
  ideas() {
    return this.panel.listIdeas();
  }

  @Post("marketing/ideas")
  createIdea(@Body() dto: CreateIdeaDto, @Req() req: AdminRequest) {
    return this.panel.createIdea(dto, req.user?.id);
  }

  @Patch("marketing/ideas/:id")
  updateIdea(@Param("id", uuid()) id: string, @Body() dto: UpdateIdeaDto) {
    return this.panel.updateIdea(id, dto);
  }

  @Delete("marketing/ideas/:id")
  removeIdea(@Param("id", uuid()) id: string) {
    return this.panel.removeIdea(id);
  }

  @Post("marketing/ideas/:id/convert-to-campaign")
  convertIdeaToCampaign(@Param("id", uuid()) id: string, @Req() req: AdminRequest) {
    return this.panel.convertIdeaToCampaign(id, req.user?.id);
  }

  @Get("notifications")
  notifications(@Query("unread") unread?: string, @Query("type") type?: string, @Req() req?: AdminRequest) {
    return this.panel.listNotifications({ admin: true, userId: req?.user?.id, unread: unread === "true", type });
  }

  @Get("notifications/deliveries")
  notificationDeliveries(@Query("status") status?: string) {
    return this.panel.listDeliveries(status);
  }

  @Get("notifications/preferences")
  notificationPreferences(@Req() req: AdminRequest) {
    return this.panel.getNotificationPreferences(req.user?.id ?? "");
  }

  @Patch("notifications/preferences")
  updateNotificationPreferences(@Body() dto: UpdateNotificationPreferencesDto, @Req() req: AdminRequest) {
    return this.panel.updateNotificationPreferences(req.user?.id ?? "", dto);
  }

  @Get("notifications/unread-count")
  unreadCount(@Req() req: AdminRequest) {
    return this.panel.unreadCount(req.user?.id, true);
  }

  @Post("notifications")
  createNotification(@Body() dto: CreateNotificationDto, @Req() req: AdminRequest) {
    return this.panel.createNotification(dto, req.user?.id);
  }

  @Patch("notifications/:id/read")
  markRead(@Param("id", uuid()) id: string) {
    return this.panel.markRead(id);
  }

  @Post("notifications/read-all")
  markAllRead(@Req() req: AdminRequest) {
    return this.panel.markAllRead(req.user?.id);
  }

  @Post("notifications/deliveries/:id/retry")
  retryDelivery(@Param("id", uuid()) id: string) {
    return this.panel.sendEmailDelivery(id);
  }

  @Get("reports")
  reports(@Query("from") from?: string, @Query("to") to?: string) {
    return this.panel.reports(from, to);
  }
}
