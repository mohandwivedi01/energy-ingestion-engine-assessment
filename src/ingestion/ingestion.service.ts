import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MeterDto } from './dto/meter.dto';
import { VehicleDto } from './dto/vehicle.dto';

@Injectable()
export class IngestionService {
  constructor(private prisma: PrismaService) {}

  async handleIngestion(payload: MeterDto | VehicleDto) {
    if (payload.meterId) {
      return this.handleMeter(payload as MeterDto);
    }

    if (payload.vehicleId) {
      return this.handleVehicle(payload as VehicleDto);
    }
  }

  // 🔥 METER INGESTION
  async handleMeter(data: MeterDto) {
    const timestamp = new Date(data.timestamp);

    await this.prisma.$transaction([
      // ❄️ Cold Path (Append-only)
      this.prisma.meterTelemetry.create({
        data: {
          meterId: data.meterId,
          kwhConsumedAc: data.kwhConsumedAc,
          voltage: data.voltage,
          timestamp,
        },
      }),

      // 🔥 Hot Path (Upsert)
      this.prisma.liveMeter.upsert({
        where: { meterId: data.meterId },
        update: {
          kwhConsumedAc: data.kwhConsumedAc,
          voltage: data.voltage,
          lastTimestamp: timestamp,
        },
        create: {
          meterId: data.meterId,
          kwhConsumedAc: data.kwhConsumedAc,
          voltage: data.voltage,
          lastTimestamp: timestamp,
        },
      }),
    ]);

    return { message: 'Meter telemetry ingested successfully' };
  }

  // 🔥 VEHICLE INGESTION
  async handleVehicle(data: VehicleDto) {
    const timestamp = new Date(data.timestamp);

    await this.prisma.$transaction([
      // ❄️ Cold Path
      this.prisma.vehicleTelemetry.create({
        data: {
          vehicleId: data.vehicleId,
          soc: data.soc,
          kwhDeliveredDc: data.kwhDeliveredDc,
          batteryTemp: data.batteryTemp,
          timestamp,
        },
      }),

      // 🔥 Hot Path
      this.prisma.liveVehicle.upsert({
        where: { vehicleId: data.vehicleId },
        update: {
          soc: data.soc,
          kwhDeliveredDc: data.kwhDeliveredDc,
          batteryTemp: data.batteryTemp,
          lastTimestamp: timestamp,
        },
        create: {
          vehicleId: data.vehicleId,
          soc: data.soc,
          kwhDeliveredDc: data.kwhDeliveredDc,
          batteryTemp: data.batteryTemp,
          lastTimestamp: timestamp,
        },
      }),
    ]);

    return { message: 'Vehicle telemetry ingested successfully' };
  }
}
