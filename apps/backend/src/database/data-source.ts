import 'dotenv/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { ALL_ENTITIES } from '../entities/entity.module';

export function buildDataSourceOptions(): DataSourceOptions {
  const databaseUrl = process.env.DATABASE_URL;
  const sslEnabled = process.env.DATABASE_SSL === 'true';

  return {
    type: 'postgres',
    ...(databaseUrl
      ? { url: databaseUrl }
      : {
          host: process.env.DATABASE_HOST ?? 'localhost',
          port: Number.parseInt(process.env.DATABASE_PORT ?? '5432', 10),
          username: process.env.DATABASE_USER ?? 'postgres',
          password: process.env.DATABASE_PASSWORD ?? 'postgres',
          database: process.env.DATABASE_NAME ?? 'gebeya',
        }),
    ssl: sslEnabled ? { rejectUnauthorized: false } : false,
    entities: ALL_ENTITIES,
    migrations: [__dirname + '/migrations/*{.ts,.js}'],
    synchronize: false,
    logging: process.env.TYPEORM_LOGGING === 'true',
  };
}

const AppDataSource = new DataSource(buildDataSourceOptions());
export default AppDataSource;
