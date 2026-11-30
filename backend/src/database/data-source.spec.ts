import { buildDataSourceOptions, resolveDatabaseSsl } from './data-source';

describe('Database DataSource Configuration', () => {
  it('uses DATABASE_URL (pooled) by default and DATABASE_DIRECT_URL when useDirectUrl=true', () => {
    const env = {
      DATABASE_URL: 'postgres://user:pass@ep-pooler.us-east-2.aws.neon.tech/gebeya?sslmode=require',
      DATABASE_DIRECT_URL: 'postgres://user:pass@ep-direct.us-east-2.aws.neon.tech/gebeya?sslmode=require',
    } as unknown as NodeJS.ProcessEnv;

    const appOpts = buildDataSourceOptions({ useDirectUrl: false }, env) as any;
    const migrationOpts = buildDataSourceOptions({ useDirectUrl: true }, env) as any;

    expect(appOpts.url).toBe(env.DATABASE_URL);
    expect(migrationOpts.url).toBe(env.DATABASE_DIRECT_URL);
    expect(appOpts.synchronize).toBe(false);
    expect(migrationOpts.synchronize).toBe(false);
    expect(appOpts.ssl).toEqual({ rejectUnauthorized: false });
    expect(migrationOpts.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('preserves local PostgreSQL discrete connection configuration with SSL disabled', () => {
    const env = {
      DATABASE_HOST: 'localhost',
      DATABASE_PORT: '5432',
      DATABASE_USER: 'postgres',
      DATABASE_PASSWORD: 'secret',
      DATABASE_NAME: 'gebeya_local',
      DATABASE_SSL: 'false',
    } as unknown as NodeJS.ProcessEnv;

    const opts = buildDataSourceOptions({ useDirectUrl: false }, env) as any;
    expect(opts.url).toBeUndefined();
    expect(opts.host).toBe('localhost');
    expect(opts.port).toBe(5432);
    expect(opts.database).toBe('gebeya_local');
    expect(opts.ssl).toBe(false);
    expect(opts.synchronize).toBe(false);
  });

  it('detects SSL requirement from Neon host or DATABASE_SSL=true', () => {
    expect(
      resolveDatabaseSsl('postgres://u:p@localhost:5432/db', {
        DATABASE_SSL: 'false',
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(false);

    expect(
      resolveDatabaseSsl('postgres://u:p@ep-test.neon.tech/db', {} as NodeJS.ProcessEnv),
    ).toEqual({ rejectUnauthorized: false });

    expect(
      resolveDatabaseSsl('postgres://u:p@localhost:5432/db', {
        DATABASE_SSL: 'true',
        DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
      } as unknown as NodeJS.ProcessEnv),
    ).toEqual({ rejectUnauthorized: true });
  });
});
