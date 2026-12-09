import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/decorators";
import { AdminPanelService } from "./admin-panel.service";

@Public()
@Controller("payments")
export class PublicPaymentMethodsController {
  constructor(private readonly panel: AdminPanelService) {}

  @Get("methods")
  methods() {
    return this.panel.listPaymentMethods(true);
  }
}
