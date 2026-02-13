import { Module } from '@nestjs/common';
import { IngestionService } from './ingestion.service';
import { IngestionController } from './ingestion.controller';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  controllers: [IngestionController],
  providers: [IngestionService, PrismaService],
})
export class IngestionModule {}
