import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlignmentAndDeliveryAuth1764400000000 implements MigrationInterface {
  name = 'AlignmentAndDeliveryAuth1764400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_orders" ADD COLUMN IF NOT EXISTS "contact_info" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_orders" ADD COLUMN IF NOT EXISTS "contact_info" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_orders" ADD COLUMN IF NOT EXISTS "assigned_delivery_user_id" uuid`,
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'FK_vendor_orders_assigned_delivery_user'
        ) THEN
          ALTER TABLE "vendor_orders"
            ADD CONSTRAINT "FK_vendor_orders_assigned_delivery_user"
            FOREIGN KEY ("assigned_delivery_user_id")
            REFERENCES "users"("id")
            ON DELETE SET NULL;
        END IF;
      END $$;
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendor_orders_assigned_delivery_user" ON "vendor_orders" ("assigned_delivery_user_id")`,
    );

    // Replace global unique constraint/index on payment.idempotency_key with user+order scoped unique index
    await queryRunner.query(`
      DO $$
      DECLARE
        con_name text;
      BEGIN
        SELECT c.conname INTO con_name
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
        WHERE t.relname = 'payment'
          AND c.contype = 'u'
          AND array_length(c.conkey, 1) = 1
          AND a.attname = 'idempotency_key'
        LIMIT 1;
        IF con_name IS NOT NULL THEN
          EXECUTE format('ALTER TABLE "payment" DROP CONSTRAINT IF EXISTS %I', con_name);
        END IF;
      END $$;
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_payment_user_order_idempotency" ON "payment" ("user_id", "customer_order_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_payment_user_order_idempotency"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_vendor_orders_assigned_delivery_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_orders" DROP CONSTRAINT IF EXISTS "FK_vendor_orders_assigned_delivery_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_orders" DROP COLUMN IF EXISTS "assigned_delivery_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vendor_orders" DROP COLUMN IF EXISTS "contact_info"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_orders" DROP COLUMN IF EXISTS "contact_info"`,
    );
  }
}
