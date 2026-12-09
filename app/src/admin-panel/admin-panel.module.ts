import { Module } from "@nestjs/common";
import { AdminPanelController } from "./admin-panel.controller";
import { AdminPanelPublicController } from "./admin-panel-public.controller";
import { AdminPanelService } from "./admin-panel.service";
import { EmailService } from "./email.service";
import { PublicPaymentMethodsController } from "./public-payment-methods.controller";

@Module({
  controllers: [AdminPanelController, AdminPanelPublicController, PublicPaymentMethodsController],
  providers: [AdminPanelService, EmailService],
  exports: [AdminPanelService],
})
export class AdminPanelModule {}
