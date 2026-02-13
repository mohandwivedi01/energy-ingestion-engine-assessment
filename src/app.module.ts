import { Module } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { IngestionModule } from './ingestion/ingestion.module';
import { AnalyticsModule } from './analytics/analytics.module';

@Module({
  imports: [IngestionModule, AnalyticsModule],
  providers: [PrismaService],
})
export class AppModule {}
