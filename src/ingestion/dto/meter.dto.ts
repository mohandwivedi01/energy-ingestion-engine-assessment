import { IsNumber, IsString, IsISO8601 } from 'class-validator';

export class MeterDto {
  @IsString()
  meterId: string;

  @IsNumber()
  kwhConsumedAc: number;

  @IsNumber()
  voltage: number;

  // ISO 8601 string representing the reading timestamp
  @IsISO8601()
  timestamp: string;
}
