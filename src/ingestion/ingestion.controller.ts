import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { IngestionService } from './ingestion.service';
import { MeterDto } from './dto/meter.dto';
import { VehicleDto } from './dto/vehicle.dto';

@Controller('v1/ingest')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Post()
  async ingest(@Body() payload: unknown) {
    const body = payload as Record<string, unknown>;

    if (body?.meterId) {
      const dto = plainToInstance(MeterDto, body);
      const errors = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      if (errors.length) {
        throw new BadRequestException(errors);
      }

      return this.ingestionService.handleMeter(dto);
    }

    if (body?.vehicleId) {
      const dto = plainToInstance(VehicleDto, body);
      const errors = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      if (errors.length) {
        throw new BadRequestException(errors);
      }

      return this.ingestionService.handleVehicle(dto);
    }

    throw new BadRequestException(
      'Invalid telemetry payload: expected meter or vehicle telemetry',
    );
  }
}
