import 'dotenv/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { ALL_ENTITIES } from '../entities/entity.module';

export interface BuildDataSourceParams {
  /**
   * When true, prefers DATABASE_DIRECT_URL (for TypeORM migrations & CLI admin).
   * When false (default), uses DATABASE_URL (Neon pooled connection for app traffic).
   */
  useDirectUrl?: boolean;
}

export function resolveDatabaseSsl(
  connectionUrl?: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean | { rejectUnauthorized: boolean } {
  const explicitSsl = env.DATABASE_SSL?.trim().toLowerCase();
  const rejectUnauthorized =
    env.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase() === 'true';

  if (explicitSsl === 'true') {
    return { rejectUnauthorized };
  }

  const lowerUrl = (connectionUrl ?? '').toLowerCase();
  const urlRequiresSsl =
    lowerUrl.includes('sslmode=require') ||
    lowerUrl.includes('sslmode=verify-full') ||
    lowerUrl.includes('sslmode=verify-ca') ||
    lowerUrl.includes('.neon.tech');

  if (urlRequiresSsl && explicitSsl !== 'false') {
    return { rejectUnauthorized };
  }

  if (explicitSsl === 'false') {
    return false;
  }

  return false;
}

export function buildDataSourceOptions(
  params: BuildDataSourceParams = {},
  env: NodeJS.ProcessEnv = process.env,
): DataSourceOptions {
  const pooledUrl = env.DATABASE_URL?.trim() || undefined;
  const directUrl = env.DATABASE_DIRECT_URL?.trim() || undefined;
  const databaseUrl = params.useDirectUrl ? (directUrl ?? pooledUrl) : pooledUrl;
  const ssl = resolveDatabaseSsl(databaseUrl, env);

  return {
    type: 'postgres',
    ...(databaseUrl
      ? { url: databaseUrl }
      : {
          host: env.DATABASE_HOST ?? 'localhost',
          port: Number.parseInt(env.DATABASE_PORT ?? '5432', 10),
          username: env.DATABASE_USER ?? 'postgres',
          password: env.DATABASE_PASSWORD ?? 'postgres',
          database: env.DATABASE_NAME ?? 'gebeya',
        }),
    ssl,
    entities: ALL_ENTITIES,
    migrations: [__dirname + '/migrations/*{.ts,.js}'],
    synchronize: false,
    logging: env.TYPEORM_LOGGING === 'true',
  };
}

// Default DataSource used by TypeORM CLI (migration:run, migration:revert, migration:show)
// and administrative scripts (seed:demo) — always prefers DATABASE_DIRECT_URL.
const AppDataSource = new DataSource(buildDataSourceOptions({ useDirectUrl: true }));
export default AppDataSource;
