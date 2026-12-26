import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { CreateOptionDto } from './create-option.dto';

export class CreateOptionGroupDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  minSelections?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  maxSelections?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  sortOrder?: number;

  /** Para grupos de biblioteca: permite deshabilitarlo globalmente. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateOptionDto)
  options?: CreateOptionDto[];
}
