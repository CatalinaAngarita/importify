import { Type } from "class-transformer";
import { PartialType } from "@nestjs/mapped-types";
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class SettingValueDto {
  @IsString()
  @MaxLength(120)
  key!: string;

  value!: unknown;
}

export class UpdateSettingsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SettingValueDto)
  settings!: SettingValueDto[];
}

export class PaymentMethodUpdateDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreatePaymentMethodDto extends PaymentMethodUpdateDto {
  @IsString()
  @MaxLength(40)
  code!: string;

  @IsString()
  @MaxLength(40)
  provider!: string;

  @IsString()
  @MaxLength(120)
  displayName!: string;
}

export class CreateCampaignDto {
  @IsString()
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsIn(["DRAFT", "ACTIVE", "PAUSED", "ENDED"])
  status?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budget?: number;

  @IsOptional()
  scope?: unknown;
}

export class UpdateCampaignDto extends PartialType(CreateCampaignDto) {}

export class CreateCouponDto {
  @IsString()
  @MaxLength(30)
  code!: string;

  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(["PERCENT", "FIXED", "FREE_SHIPPING"] as const)
  type?: "PERCENT" | "FIXED" | "FREE_SHIPPING";

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  value?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minSubtotal?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxDiscount?: number;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  usageLimit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  perUserLimit?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCouponDto extends PartialType(CreateCouponDto) {}

export class CreateIdeaDto {
  @IsString()
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn(["IDEA", "PLANNED", "IN_PROGRESS", "DONE", "DISCARDED"])
  status?: string;

  @IsOptional()
  @IsIn(["LOW", "MEDIUM", "HIGH"])
  priority?: string;

  @IsOptional()
  @IsUUID()
  campaignId?: string;
}

export class UpdateIdeaDto extends PartialType(CreateIdeaDto) {}

export class RegisterManualPaymentDto {
  @IsUUID()
  orderId!: string;

  @IsString()
  @MaxLength(40)
  methodCode!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  orderUpdates?: boolean;

  @IsOptional()
  @IsBoolean()
  payments?: boolean;

  @IsOptional()
  @IsBoolean()
  promotions?: boolean;

  @IsOptional()
  @IsBoolean()
  lowStock?: boolean;
}

export class CreateNotificationDto {
  @IsString()
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  link?: string;

  @IsOptional()
  @IsIn(["IN_APP", "EMAIL"] as const)
  channel?: "IN_APP" | "EMAIL";

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsString()
  recipientEmail?: string;

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}
