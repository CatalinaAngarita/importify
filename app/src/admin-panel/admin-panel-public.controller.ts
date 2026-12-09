import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/decorators";
import { AdminPanelService } from "./admin-panel.service";

@Public()
@Controller("admin-panel")
export class AdminPanelPublicController {
  constructor(private readonly panel: AdminPanelService) {}

  @Get("settings/public")
  publicSettings() {
    return this.panel.listPublicSettings();
  }

  @Get("payment-methods/public")
  paymentMethodsPublic() {
    return this.panel.listPaymentMethods(true);
  }
}
