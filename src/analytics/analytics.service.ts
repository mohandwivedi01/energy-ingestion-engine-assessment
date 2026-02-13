import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  testAPI() {
    return "I'm runing.....";
  }

  async getPerformance(vehicleId: string) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const vehicleAgg = await this.prisma.vehicleTelemetry.aggregate({
      where: {
        vehicleId,
        timestamp: { gte: since },
      },
      _sum: {
        kwhDeliveredDc: true,
      },
      _avg: {
        batteryTemp: true,
      },
    });

    const meterAgg = await this.prisma.meterTelemetry.aggregate({
      where: {
        timestamp: { gte: since },
      },
      _sum: {
        kwhConsumedAc: true,
      },
    });

    const totalDc = vehicleAgg._sum.kwhDeliveredDc ?? 0;
    const totalAc = meterAgg._sum.kwhConsumedAc ?? 0;

    const efficiencyRatio = totalAc > 0 ? totalDc / totalAc : 0;

    return {
      totalAc,
      totalDc,
      efficiencyRatio,
      avgBatteryTemp: vehicleAgg._avg.batteryTemp ?? 0,
      warning: efficiencyRatio < 0.85 ? '⚠ Efficiency below 85%' : 'Normal',
    };
  }
}
