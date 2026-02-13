import { Controller, Get, Param } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';

// All analytics routes are versioned under /v1 to match the assignment spec:
// GET /v1/analytics/performance/:vehicleId
@Controller('v1/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('test123')
  test() {
    return this.analyticsService.testAPI();
  }

  @Get('performance/:vehicleId')
  async getPerformance(@Param('vehicleId') vehicleId: string) {
    return await this.analyticsService.getPerformance(vehicleId);
  }
}
