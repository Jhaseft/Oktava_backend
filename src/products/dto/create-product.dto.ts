import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateOptionGroupDto } from './create-option-group.dto';
import { ProductComponentDto } from './product-component.dto';

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  includes?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  price: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateOptionGroupDto)
  optionGroups?: CreateOptionGroupDto[];

  /** Ids de grupos de BIBLIOTECA reutilizables a enganchar a este producto. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  optionGroupIds?: string[];

  /** Si el producto es un combo: productos hijos que lo componen. */
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ProductComponentDto)
  components?: ProductComponentDto[];
}
