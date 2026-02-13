import { IsNumber, IsString, IsISO8601, Min, Max } from 'class-validator';

export class VehicleDto {
  @IsString()
  vehicleId: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  soc: number;

  @IsNumber()
  kwhDeliveredDc: number;

  @IsNumber()
  batteryTemp: number;

  // ISO 8601 string representing the reading timestamp
  @IsISO8601()
  timestamp: string;
}
