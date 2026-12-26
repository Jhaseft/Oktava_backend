import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

/** Un ítem de combo: un producto hijo reutilizado dentro de otro producto. */
export class ProductComponentDto {
  @IsString()
  @IsNotEmpty()
  childProductId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  sortOrder?: number;
}
