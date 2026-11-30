export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const nodeEnv = String(config.NODE_ENV ?? 'development').trim().toLowerCase();
  const errors: string[] = [];

  if (config.PORT !== undefined && String(config.PORT).trim() !== '') {
    const port = Number(config.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push('PORT must be a valid integer between 1 and 65535.');
    }
  }

  const storageProvider = String(config.STORAGE_PROVIDER ?? 'local').trim().toLowerCase();
  if (storageProvider !== 'local' && storageProvider !== 'cloudinary') {
    errors.push('STORAGE_PROVIDER must be either "local" or "cloudinary".');
  }

  if (config.UPLOAD_MAX_GLB_BYTES !== undefined && String(config.UPLOAD_MAX_GLB_BYTES).trim() !== '') {
    const maxBytes = Number(config.UPLOAD_MAX_GLB_BYTES);
    if (!Number.isInteger(maxBytes) || maxBytes <= 0) {
      errors.push('UPLOAD_MAX_GLB_BYTES must be a positive integer.');
    }
  }

  if (nodeEnv !== 'test') {
    const hasDatabaseUrl = Boolean(String(config.DATABASE_URL ?? '').trim());
    const hasDiscreteDb = Boolean(
      String(config.DATABASE_HOST ?? '').trim() &&
        String(config.DATABASE_NAME ?? '').trim(),
    );
    if (!hasDatabaseUrl && !hasDiscreteDb) {
      errors.push(
        'Database configuration missing: set DATABASE_URL or DATABASE_HOST and DATABASE_NAME.',
      );
    }

    const jwtSecret = String(config.JWT_SECRET ?? '').trim();
    if (jwtSecret.length < 16) {
      errors.push('JWT_SECRET must be set and at least 16 characters long.');
    }

    const refreshSecret = String(config.JWT_REFRESH_SECRET ?? '').trim();
    if (refreshSecret && refreshSecret.length < 16) {
      errors.push('JWT_REFRESH_SECRET must be at least 16 characters long when set.');
    }

    if (storageProvider === 'cloudinary') {
      const missing: string[] = [];
      if (!String(config.CLOUDINARY_CLOUD_NAME ?? '').trim()) missing.push('CLOUDINARY_CLOUD_NAME');
      if (!String(config.CLOUDINARY_API_KEY ?? '').trim()) missing.push('CLOUDINARY_API_KEY');
      if (!String(config.CLOUDINARY_API_SECRET ?? '').trim()) missing.push('CLOUDINARY_API_SECRET');
      if (missing.length > 0) {
        errors.push(
          `STORAGE_PROVIDER=cloudinary requires: ${missing.join(', ')}.`,
        );
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Environment validation failed:\n- ${errors.join('\n- ')}`);
  }

  return config;
}
