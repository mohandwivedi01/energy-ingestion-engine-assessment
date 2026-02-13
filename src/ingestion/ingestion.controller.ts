import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { IngestionService } from './ingestion.service';

@Controller('v1/ingest')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Post()
  async ingest(@Body() payload: any) {
    if (!payload.meterId && !payload.vehicleId) {
      throw new BadRequestException('Invalid telemetry payload');
    }

    return this.ingestionService.handleIngestion(payload);
  }
}
