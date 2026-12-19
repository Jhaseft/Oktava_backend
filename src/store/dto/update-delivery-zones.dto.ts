import { IsArray, IsNumber, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class DeliveryZoneDto {
  /** Distancia máxima (km) que cubre esta zona. */
  @IsNumber()
  @Min(0.1)
  @Type(() => Number)
  maxKm: number;

  /** Costo del delivery para esta zona (Bs). */
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  cost: number;
}

export class UpdateDeliveryZonesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliveryZoneDto)
  zones: DeliveryZoneDto[];
}
