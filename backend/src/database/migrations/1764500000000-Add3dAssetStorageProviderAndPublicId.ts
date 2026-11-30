import { MigrationInterface, QueryRunner } from 'typeorm';

export class Add3dAssetStorageProviderAndPublicId1764500000000 implements MigrationInterface {
  name = 'Add3dAssetStorageProviderAndPublicId1764500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "vendor_3d_assets" ADD COLUMN IF NOT EXISTS "storage_provider" character varying NOT NULL DEFAULT 'local'`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_3d_assets" ADD COLUMN IF NOT EXISTS "public_id" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "vendor_3d_assets" DROP COLUMN IF EXISTS "public_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_3d_assets" DROP COLUMN IF EXISTS "storage_provider"`,
    );
  }
}
