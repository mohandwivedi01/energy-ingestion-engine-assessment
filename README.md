<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Executive Summary

This project implements a **high-scale energy ingestion engine** for a fleet of **Smart Meters** and **EVs/Chargers**, built with `NestJS` and `PostgreSQL`.  
It ingests polymorphic telemetry streams every 60 seconds, persists them into **hot (operational)** and **cold (historical)** stores, and exposes an optimized analytical endpoint to compute **24-hour vehicle performance and efficiency**.

The system is designed to scale to **10,000+ devices** and **14.4M telemetry records per day**, with a clear separation of concerns between ingestion, storage, and analytics.

---

## Architecture Overview

- **Framework**: `NestJS` (TypeScript)
- **Database**: `PostgreSQL` (accessed via `Prisma`)
- **Containers**: `docker-compose` for API + DB

### Main Modules

- **`AppModule`**: Root module wiring ingestion and analytics.
- **`IngestionModule`**:
  - `IngestionController` – exposes `POST /v1/ingest` as a polymorphic ingestion endpoint.
  - `IngestionService` – orchestrates hot/cold persistence for Meter and Vehicle telemetry.
- **`AnalyticsModule`**:
  - `AnalyticsController` – exposes `GET /v1/analytics/performance/:vehicleId`.
  - `AnalyticsService` – executes optimized 24‑hour aggregation queries.
- **`PrismaService`**: Singleton database client, reused across modules.

---

## System Design Diagram (Markdown)

```text
                  +---------------------+
                  |  External Devices   |
                  |                     |
                  |  - Smart Meters     |
                  |  - EVs / Chargers   |
                  +----------+----------+
                             |
                             | 1-min heartbeats (JSON)
                             v
                   +----------------------+
                   |  NestJS API         |
                   |  (`IngestionModule`)|
                   +----------+----------+
                              |
          +-------------------+---------------------+
          |                                         |
          v                                         v
 +-----------------------+               +------------------------+
 |  Cold Store (History) |               | Hot Store (Live State)|
 |  `meter_telemetry`    |               | `live_meters`         |
 |  `vehicle_telemetry`  |               | `live_vehicles`       |
 +-----------+-----------+               +-----------+-----------+
             |                                       |
             +-------------------+-------------------+
                                 |
                                 v
                       +----------------------+
                       |  AnalyticsModule     |
                       |  GET /v1/analytics/  |
                       |  performance/:id     |
                       +----------+-----------+
                                  |
                                  v
                       24h AC/DC efficiency,
                       avg battery temperature
```

---

## Ingestion Flow Explanation

- **Unified endpoint**: `POST /v1/ingest`
  - Accepts **either** a Meter payload or a Vehicle payload:
    - **Meter Stream**: `{ meterId, kwhConsumedAc, voltage, timestamp }`
    - **Vehicle Stream**: `{ vehicleId, soc, kwhDeliveredDc, batteryTemp, timestamp }`

- **Polymorphic routing & validation**
  - `IngestionController` inspects the payload:
    - If it contains `meterId` → converted to `MeterDto`, validated with `class-validator`.
    - If it contains `vehicleId` → converted to `VehicleDto`, validated with `class-validator`.
    - Otherwise → `400 Bad Request (Invalid telemetry payload)`.
  - Validation ensures:
    - Required IDs are strings.
    - Numeric fields are numbers and in valid ranges (e.g. `0 <= soc <= 100`).
    - `timestamp` is a valid ISO‑8601 datetime string.

- **Hot + Cold persistence (single transaction)**
  - For **Meter telemetry**:
    - **Cold path** (`meter_telemetry`): `INSERT` a new row for every reading.
    - **Hot path** (`live_meters`): `UPSERT` the current state keyed by `meterId`.
  - For **Vehicle telemetry**:
    - **Cold path** (`vehicle_telemetry`): `INSERT` new row per reading.
    - **Hot path** (`live_vehicles`): `UPSERT` the latest SoC and thermal state keyed by `vehicleId`.
  - Both paths use a **single Prisma `$transaction`** to guarantee atomicity.

This design keeps ingestion **append‑only for history** while maintaining an **O(1)** lookup for “current status” without scanning large tables.

---

## Hot vs Cold Storage Strategy

The data model (in `prisma/schema.prisma`) explicitly separates **operational** from **historical** data.

- **Hot / Operational Store**
  - `LiveMeter` → table `live_meters`
    - Primary key: `meterId`
    - Stores: `kwhConsumedAc`, `voltage`, `lastTimestamp`, `updatedAt`
  - `LiveVehicle` → table `live_vehicles`
    - Primary key: `vehicleId`
    - Stores: `soc`, `kwhDeliveredDc`, `batteryTemp`, `lastTimestamp`, `updatedAt`
  - **Usage**:
    - Dashboards querying CURRENT state: last known SoC, voltage, AC/DC draw.
    - Avoids scanning millions of records for current status.

- **Cold / Historical Store**
  - `MeterTelemetry` → table `meter_telemetry`
    - Columns: `id`, `meterId`, `kwhConsumedAc`, `voltage`, `timestamp`
    - Indexes:
      - `@@index([meterId, timestamp(sort: Desc)])`
      - `@@index([timestamp])`
  - `VehicleTelemetry` → table `vehicle_telemetry`
    - Columns: `id`, `vehicleId`, `soc`, `kwhDeliveredDc`, `batteryTemp`, `timestamp`
    - Indexes:
      - `@@index([vehicleId, timestamp(sort: Desc)])`
      - `@@index([timestamp])`
  - **Usage**:
    - Time‑series analytics, historical reporting, and 24‑hour aggregation queries.

This hot/cold split is crucial for scaling write throughput and read performance independently.

---

## Insert vs Upsert Justification

- **Cold path – Insert only**
  - Historical telemetry is **append‑only**:
    - `meter_telemetry.create(...)`
    - `vehicle_telemetry.create(...)`
  - Rationale:
    - Preserves a full audit trail.
    - Enables accurate long‑term analytics and forensic debugging.

- **Hot path – Upsert**
  - Operational snapshots use **UPSERT** (insert or update):
    - `liveMeter.upsert({ where: { meterId }, update: {...}, create: {...} })`
    - `liveVehicle.upsert({ where: { vehicleId }, update: {...}, create: {...} })`
  - Rationale:
    - At most one “live” row per device.
    - Constant‑time lookup by device ID.
    - Ensures the dashboard never needs to scan cold tables for current status.
  - Both operations (insert to cold + upsert to hot) are executed in a **single database transaction** per request to ensure atomicity and consistency.

---

## Indexing & Query Optimization Strategy

### Time‑range oriented indexes

- **Vehicle telemetry**
  - `@@index([vehicleId, timestamp(sort: Desc)])`
  - `@@index([timestamp])`
  - Optimizes queries of the form:
    - “All telemetry for a given vehicle in the last 24 hours.”
    - “All telemetry in a time window regardless of vehicle.”

- **Meter telemetry**
  - `@@index([meterId, timestamp(sort: Desc)])`
  - `@@index([timestamp])`
  - Supports:
    - Per‑meter trends and debugging.
    - 24‑hour fleet‑level AC consumption analytics.

### Avoiding full table scans

- The analytical endpoint always filters by **time window** (`timestamp >= :since`), and for vehicles also by `vehicleId`.
- PostgreSQL can use the composite index `(vehicleId, timestamp)` to serve the 24‑hour query efficiently even at large scales.
- Additional `timestamp`‑only indexes allow future global time‑range reports without table scans.
- The hot tables (`live_meters`, `live_vehicles`) remain small and heavily cached due to their **one‑row‑per‑device** design.

### Future partitioning

For true “billions of rows” scale, the current schema is ready to be evolved to:

- **Time‑based partitioning** on the cold tables by day/month.
- Optional **device‑based sub‑partitioning** if some meters or vehicles are extremely hot.

---

## Analytical Endpoint: Vehicle Performance

### Route

- **`GET /v1/analytics/performance/:vehicleId`**

### Behavior

For the last **24 hours**:

- **Total energy consumed (AC)** (`totalAc`):
  - Sum of `kwhConsumedAc` from `meter_telemetry` for the relevant 24‑hour window.
  - In this implementation, aggregation is at the **fleet‑level** time window, with the schema and indexes designed so it can be narrowed to per‑vehicle meter mappings in a future iteration.
- **Total energy delivered (DC)** (`totalDc`):
  - Sum of `kwhDeliveredDc` from `vehicle_telemetry` filtered by:
    - `vehicleId`
    - `timestamp >= now() - 24h`
- **Efficiency ratio** (`efficiencyRatio`):
  - \( \text{efficiency} = \frac{\text{totalDc}}{\text{totalAc}} \) (0 if `totalAc == 0`)
  - Emits a warning if efficiency `< 0.85` as a hardware‑health signal.
- **Average battery temperature** (`avgBatteryTemp`):
  - Average of `batteryTemp` from `vehicle_telemetry` over the 24‑hour window.

### Query pattern (high‑level)

- `VehicleTelemetry.aggregate` with:
  - `where: { vehicleId, timestamp: { gte: since } }`
  - `_sum: { kwhDeliveredDc: true }`
  - `_avg: { batteryTemp: true }`
- `MeterTelemetry.aggregate` with:
  - `where: { timestamp: { gte: since } }`
  - `_sum: { kwhConsumedAc: true }`

Because both queries are constrained by indexed columns, they avoid full scans and remain practical at high volumes.

---

## Scalability: 14.4M Records / Day

### Throughput assumptions

- **10,000 devices** (meters + vehicles).
- **1 reading per minute per device**.
- That is:
  - \( 10{,}000 \times 60 \times 24 = 14{,}400{,}000 \) **rows/day** (cold path only).
  - Each reading also updates **one hot row**, so:
    - 14.4M inserts/day (cold)
    - 14.4M upserts/day (hot)

### Why this design can handle it

- **Write patterns are simple and append‑only** on cold tables.
- **Hot tables remain bounded** (1 row per device, ~10k rows).
- **Indexes are narrow and aligned with access patterns**:
  - Composite `(deviceId, timestamp)` indexes are well‑suited to sequential inserts and time‑range reads.
- **PostgreSQL** can comfortably handle this ingest rate on modest hardware if:
  - Proper connection pooling (e.g. `pgbouncer`/Nest pooling config).
  - Periodic **VACUUM / autovacuum** and **partitioning** once data grows.

### Future scalability enhancements

- Introduce **logical partitioning** on cold tables by day or month.
- Move ingestion from direct HTTP into **Kafka/RabbitMQ** with batched writes.
- Add **read replicas** for analytics to offload heavy queries.
- Implement **pre‑aggregated materialized views** for common 24‑hour and 7‑day windows.

---

## Docker Setup

The project ships with a `docker-compose.yml` that starts both the API and PostgreSQL.

- **Services**
  - `api`:
    - Builds from the local Dockerfile.
    - Exposes `3000` → NestJS API.
    - Environment:
      - `DATABASE_URL=postgresql://postgres:postgres@postgres:5432/energy`
      - `NODE_ENV=development`
    - Command: `pnpm run start:dev`
  - `postgres`:
    - Image: `postgres:14-alpine`
    - Default credentials: `postgres` / `postgres`
    - DB name: `energy`
    - Exposes `5431` (host) → `5432` (container)

---

## How to Run the Project

### 1. Prerequisites

- `Docker` and `docker-compose`
- `pnpm` (for local development if running outside Docker)

### 2. Start with Docker (recommended)

```bash
docker-compose up --build
```

Then:

- API is available at `http://localhost:3000`.
- Example calls:
  - `POST http://localhost:3000/v1/ingest` – send meter or vehicle telemetry.
  - `GET  http://localhost:3000/v1/analytics/performance/:vehicleId`

### 3. Local development (without Docker)

```bash
pnpm install

# Ensure PostgreSQL is running and DATABASE_URL is set
export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/energy"

# Run database migrations (if added) or generate Prisma client
pnpm prisma generate

# Start the app
pnpm run start:dev
```

---

## Design Tradeoffs

- **Single HTTP ingestion endpoint vs message queue**
  - Chose HTTP `POST /v1/ingest` for simplicity and demo clarity.
  - In production, this would likely front a queue (Kafka/RabbitMQ) to absorb bursts and decouple ingestion from DB writes.

- **Fleet‑level AC aggregation vs explicit per‑vehicle mapping**
  - Current implementation aggregates AC over the time window, not per vehicle.
  - Schema and query patterns are compatible with introducing a `vehicle_meter_mapping` table later to scope AC per vehicle/charger.

- **Single PostgreSQL instance vs multi‑tier storage**
  - For the assignment, both hot and cold live in the same PostgreSQL cluster (logical separation via tables).
  - At very large scale, you could:
    - Move cold historical data into a columnar or time‑series store.
    - Keep hot data (live tables) in a low‑latency OLTP cluster.

- **Prisma + NestJS**
  - Offers strong typing and a clean repository layer.
  - Query patterns are explicit and easy to evolve (e.g. partitioning, read replicas).

---

## Future Improvements

- **Partitioned tables** for `meter_telemetry` and `vehicle_telemetry`.
- **Background workers** / CQRS:
  - Command side (ingestion) remains write‑optimized.
  - Query side (analytics) uses pre‑aggregated tables/materialized views.
- **Per‑vehicle meter association**:
  - Introduce explicit mapping to compute AC strictly for a vehicle’s own chargers.
- **Observability**
  - Add metrics (Prometheus), tracing, and structured logging around ingestion and analytics.
- **Rate limiting & back‑pressure**
  - Add rate limiting on `/v1/ingest` and connection pooling to protect the DB under bursty load.

