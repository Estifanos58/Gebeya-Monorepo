import { MigrationInterface, QueryRunner } from 'typeorm';

export class ModernizeGebeyaMarketplaceSchema1764300000000 implements MigrationInterface {
  name = 'ModernizeGebeyaMarketplaceSchema1764300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // Enums (safe creation for both fresh and existing databases)
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "user_role_enum" AS ENUM ('admin', 'customer', 'vendor', 'merchant', 'delivery');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "vendor_application_status_enum" AS ENUM ('pending_review', 'approved', 'changes_requested', 'rejected');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "product_status_enum" AS ENUM ('published', 'draft', 'archived');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "customer_order_payment_status_enum" AS ENUM ('pending', 'paid', 'failed', 'refunded', 'simulated_no_charge');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "order_fulfillment_status_enum" AS ENUM ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "payment_status_enum" AS ENUM ('pending', 'success', 'failed', 'timeout');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "payment_gateway_enum" AS ENUM ('chapa', 'stripe', 'flutterwave');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "inventory_adjustment_reason_enum" AS ENUM ('restock', 'order_placed', 'manual_adjustment', 'return', 'damaged');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "vendor_notification_type_enum" AS ENUM ('order', 'low_stock', 'asset', 'store');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "customer_activity_action_enum" AS ENUM ('purchased', 'wishlisted', 'viewed_3d', 'added_to_bag');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "asset_kind_enum" AS ENUM ('display', 'wearable', 'avatar');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "activity_log_type_enum" AS ENUM ('info', 'warning', 'error');
      EXCEPTION WHEN duplicate_object THEN null;
      END $$;
    `);

    // 1. users
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "email" varchar NOT NULL,
        "first_name" varchar NOT NULL,
        "last_name" varchar NOT NULL,
        "display_name" varchar,
        "avatar_initials" varchar(8),
        "isActive" boolean NOT NULL DEFAULT true,
        "joined_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "role" "user_role_enum" NOT NULL DEFAULT 'customer',
        "phone_number" varchar,
        "address" varchar,
        "profile_picture" varchar,
        "age" integer,
        "is_email_verified" boolean NOT NULL DEFAULT false,
        "banned" boolean NOT NULL DEFAULT false,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "UQ_users_external_id" UNIQUE ("external_id")
      )
    `);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "external_id" varchar`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "display_name" varchar`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_initials" varchar(8)`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "joined_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP NOT NULL DEFAULT now()`);
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_simulated_demo" boolean NOT NULL DEFAULT false`);

    // 2. credentials
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "credentials" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "password" varchar NOT NULL,
        "otp" integer,
        "otp_expires_at" TIMESTAMP,
        "temporary_token" varchar,
        "token_expires_at" TIMESTAMP,
        "refresh_token" varchar,
        "refresh_token_expires_at" TIMESTAMP,
        CONSTRAINT "PK_credentials_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_credentials_user_id" UNIQUE ("user_id"),
        CONSTRAINT "FK_credentials_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // 3. saved_addresses
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "saved_addresses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "user_id" uuid NOT NULL,
        "label" varchar NOT NULL,
        "recipient" varchar NOT NULL,
        "phone" varchar NOT NULL,
        "city" varchar NOT NULL,
        "sub_city" varchar NOT NULL,
        "street_address" varchar NOT NULL,
        "postal_code" varchar,
        "is_default" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_saved_addresses_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_saved_addresses_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_saved_addresses_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // 4. store
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "store" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "slug" varchar NOT NULL,
        "name" varchar NOT NULL,
        "tagline" varchar,
        "description" text,
        "origin" varchar,
        "founded" varchar,
        "logo_url" text,
        "banner_url" text,
        "categories" jsonb NOT NULL DEFAULT '[]',
        "primary_color" varchar,
        "secondary_color" varchar,
        "showroom_enabled" boolean NOT NULL DEFAULT true,
        "showroom_template" varchar NOT NULL DEFAULT 'general-retail',
        "featured_product_ids" jsonb NOT NULL DEFAULT '[]',
        "is_featured_in_atrium" boolean NOT NULL DEFAULT false,
        "rating" numeric(3,2) NOT NULL DEFAULT 0,
        "is_verified" boolean NOT NULL DEFAULT false,
        "verification_note" text,
        "banned" boolean NOT NULL DEFAULT false,
        "ban_reason" text,
        "email" varchar,
        "location" varchar,
        "phone_number" varchar,
        "business_reg_number" varchar,
        "lead_time_days" integer NOT NULL DEFAULT 3,
        "return_policy" text,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "user_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_store_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_store_external_id" UNIQUE ("external_id"),
        CONSTRAINT "UQ_store_slug" UNIQUE ("slug"),
        CONSTRAINT "UQ_store_user_id" UNIQUE ("user_id"),
        CONSTRAINT "FK_store_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    // 5. vendor_applications
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vendor_applications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "user_id" uuid NOT NULL,
        "store_name" varchar NOT NULL,
        "store_slug" varchar NOT NULL,
        "origin" varchar NOT NULL,
        "founded" varchar NOT NULL,
        "tagline" varchar NOT NULL,
        "description" text NOT NULL,
        "categories" jsonb NOT NULL DEFAULT '[]',
        "email" varchar NOT NULL,
        "phone" varchar NOT NULL,
        "business_reg_number" varchar NOT NULL,
        "lead_time_days" integer NOT NULL DEFAULT 3,
        "return_policy" text NOT NULL,
        "primary_color" varchar NOT NULL,
        "secondary_color" varchar NOT NULL,
        "logo_url" text NOT NULL,
        "banner_url" text NOT NULL,
        "showroom_template" varchar NOT NULL DEFAULT 'general-retail',
        "status" "vendor_application_status_enum" NOT NULL DEFAULT 'pending_review',
        "review_notes" text,
        "reviewed_by_user_id" uuid,
        "submitted_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "reviewed_at" TIMESTAMP,
        "store_id" uuid,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vendor_applications_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_vendor_applications_external_id" UNIQUE ("external_id"),
        CONSTRAINT "UQ_vendor_applications_store_slug" UNIQUE ("store_slug"),
        CONSTRAINT "FK_vendor_applications_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vendor_applications_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE SET NULL
      )
    `);

    // 6. Category
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "Category" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "slug" varchar NOT NULL,
        "name" varchar NOT NULL,
        "short_label" varchar,
        "tagline" varchar,
        "description" text,
        "accent_hex" varchar,
        "banner_image" varchar,
        "gateway_position" jsonb,
        "gateway_rotation_y" double precision NOT NULL DEFAULT 0,
        "gateway_camera_position" jsonb,
        "gateway_camera_target" jsonb,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_Category_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_Category_external_id" UNIQUE ("external_id"),
        CONSTRAINT "UQ_Category_slug" UNIQUE ("slug")
      )
    `);

    // 7. products
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "products" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "slug" varchar NOT NULL,
        "name" varchar NOT NULL,
        "price" numeric(10,2) NOT NULL DEFAULT 0,
        "currency" varchar NOT NULL DEFAULT 'USD',
        "tagline" text,
        "description" text,
        "materials" text,
        "primary_material" varchar,
        "color_family" varchar,
        "dimensions" varchar,
        "edition_note" text,
        "cover" varchar NOT NULL,
        "fallback_tone" varchar,
        "gallery_images" jsonb NOT NULL DEFAULT '[]',
        "size_chart" jsonb,
        "model_photo_sets" jsonb,
        "display_model_url" varchar,
        "lod_display_model_url" varchar,
        "wearable_model_url" varchar,
        "lod_wearable_model_url" varchar,
        "wearable_garment_id" varchar,
        "model_representation" varchar NOT NULL DEFAULT 'illustrative',
        "seller_asset_metadata" jsonb,
        "model_scale" double precision,
        "target_dimensions_m" jsonb,
        "model_pivot" jsonb,
        "model_rotation_y" double precision,
        "asset_status" varchar,
        "procedural_type" varchar,
        "procedural_studio_model" varchar,
        "featured_in_3d" boolean NOT NULL DEFAULT false,
        "is_new_arrival" boolean NOT NULL DEFAULT false,
        "is_featured_in_atrium" boolean NOT NULL DEFAULT false,
        "sizes" jsonb NOT NULL DEFAULT '[]',
        "status" "product_status_enum" NOT NULL DEFAULT 'published',
        "vendor_asset_id" varchar,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "category_id" uuid NOT NULL,
        "store_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_products_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_products_external_id" UNIQUE ("external_id"),
        CONSTRAINT "UQ_products_slug" UNIQUE ("slug"),
        CONSTRAINT "FK_products_category" FOREIGN KEY ("category_id") REFERENCES "Category"("id"),
        CONSTRAINT "FK_products_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE
      )
    `);

    // 8. product_variants
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_variants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "product_id" uuid NOT NULL,
        "name" varchar NOT NULL,
        "swatch_hex" varchar NOT NULL,
        "three_tint_hex" varchar NOT NULL,
        "price_delta" numeric(10,2) NOT NULL DEFAULT 0,
        "in_stock" boolean NOT NULL DEFAULT true,
        "stock_quantity" integer NOT NULL DEFAULT 0,
        "sku_code" varchar,
        "low_stock_threshold" integer NOT NULL DEFAULT 3,
        "sort_order" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_variants_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_product_variants_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_product_variants_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);

    // 9. product_skus
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_skus" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "product_id" uuid NOT NULL,
        "variant_id" uuid,
        "size" varchar NOT NULL DEFAULT 'Standard',
        "price" numeric(10,2) NOT NULL,
        "quantity" integer NOT NULL DEFAULT 0,
        "reserved_quantity" integer NOT NULL DEFAULT 0,
        "color" varchar NOT NULL,
        "sku_code" varchar,
        "low_stock_threshold" integer NOT NULL DEFAULT 3,
        "is_active" boolean NOT NULL DEFAULT true,
        "prev_price" numeric(10,2),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_skus_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_product_skus_external_id" UNIQUE ("external_id"),
        CONSTRAINT "UQ_product_skus_sku_code" UNIQUE ("sku_code"),
        CONSTRAINT "FK_product_skus_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_product_skus_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE
      )
    `);

    // 10. product_reviews & product_questions & comment
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_reviews" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "product_id" uuid NOT NULL,
        "user_id" uuid,
        "author_name" varchar NOT NULL,
        "rating" integer NOT NULL,
        "title" varchar NOT NULL,
        "comment" text NOT NULL,
        "verified_purchase" boolean NOT NULL DEFAULT false,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "created_at_label" varchar,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_reviews_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_product_reviews_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_product_reviews_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_product_reviews_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_questions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "product_id" uuid NOT NULL,
        "user_id" uuid,
        "author_name" varchar NOT NULL,
        "question" text NOT NULL,
        "answer" text,
        "answered_by" varchar,
        "answered_by_user_id" uuid,
        "answered_at" TIMESTAMP,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "created_at_label" varchar,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_product_questions_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_product_questions_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_product_questions_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_product_questions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "comment" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "message" text NOT NULL,
        "product_id" uuid,
        "store_id" uuid,
        "review" integer,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_comment_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_comment_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_comment_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_comment_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE
      )
    `);

    // 11. cart & cart_item
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cart" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_cart_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_cart_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cart_item" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "cart_id" uuid NOT NULL,
        "product_sku_id" uuid NOT NULL,
        "product_id" uuid,
        "variant_id" uuid,
        "size" varchar NOT NULL DEFAULT 'Standard',
        "quantity" integer NOT NULL,
        CONSTRAINT "PK_cart_item_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_cart_item_cart" FOREIGN KEY ("cart_id") REFERENCES "cart"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_cart_item_sku" FOREIGN KEY ("product_sku_id") REFERENCES "product_skus"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_cart_item_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_cart_item_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL
      )
    `);

    // 12. wishlist_items & recently_viewed_items
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "wishlist_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_wishlist_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_wishlist_user_product" UNIQUE ("user_id", "product_id"),
        CONSTRAINT "FK_wishlist_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_wishlist_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "recently_viewed_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "product_id" uuid NOT NULL,
        "viewed_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_recently_viewed_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_recently_viewed_user_product" UNIQUE ("user_id", "product_id"),
        CONSTRAINT "FK_recently_viewed_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_recently_viewed_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
      )
    `);

    // 13. wearable_garments & saved_tryon_outfits
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "wearable_garments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar NOT NULL,
        "product_id" uuid NOT NULL,
        "store_id" uuid NOT NULL,
        "product_slug" varchar NOT NULL,
        "name" varchar NOT NULL,
        "category_slug" varchar NOT NULL,
        "garment_slot" varchar NOT NULL,
        "default_variant_id" varchar NOT NULL,
        "default_size" varchar NOT NULL,
        "available_sizes" jsonb NOT NULL DEFAULT '[]',
        "is_curated" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_wearable_garments_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_wearable_garments_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_wearable_garments_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_wearable_garments_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "saved_tryon_outfits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "user_id" uuid NOT NULL,
        "name" varchar NOT NULL,
        "worn_garments" jsonb NOT NULL DEFAULT '{}',
        "shoe_size_system" varchar NOT NULL DEFAULT 'EU',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_saved_tryon_outfits_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_saved_tryon_outfits_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_saved_tryon_outfits_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    // 14. customer_orders, vendor_orders, order_items, payment
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "customer_orders" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "order_number" varchar NOT NULL,
        "user_id" uuid,
        "recipient" varchar NOT NULL,
        "email" varchar NOT NULL,
        "city" varchar NOT NULL,
        "address" varchar NOT NULL,
        "delivery_notes" text,
        "subtotal" numeric(10,2) NOT NULL,
        "shipping_fee" numeric(10,2) NOT NULL DEFAULT 0,
        "total" numeric(10,2) NOT NULL,
        "currency" varchar NOT NULL DEFAULT 'USD',
        "item_count" integer NOT NULL DEFAULT 0,
        "vendor_count" integer NOT NULL DEFAULT 1,
        "payment_status" "customer_order_payment_status_enum" NOT NULL DEFAULT 'pending',
        "is_simulated" boolean NOT NULL DEFAULT false,
        "placed_at_label" varchar,
        "placed_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_orders_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_customer_orders_external_id" UNIQUE ("external_id"),
        CONSTRAINT "UQ_customer_orders_order_number" UNIQUE ("order_number"),
        CONSTRAINT "FK_customer_orders_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vendor_orders" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "customer_order_id" uuid NOT NULL,
        "order_number" varchar NOT NULL,
        "store_id" uuid NOT NULL,
        "vendor_name" varchar NOT NULL,
        "customer_id" uuid,
        "customer_external_id" varchar,
        "customer_name" varchar NOT NULL,
        "customer_email" varchar NOT NULL,
        "city" varchar NOT NULL,
        "address" varchar NOT NULL,
        "delivery_notes" text,
        "subtotal" numeric(10,2) NOT NULL,
        "status" "order_fulfillment_status_enum" NOT NULL DEFAULT 'pending',
        "tracking_number" varchar,
        "timeline" jsonb NOT NULL DEFAULT '[]',
        "is_simulated" boolean NOT NULL DEFAULT false,
        "placed_at_label" varchar,
        "placed_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vendor_orders_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_vendor_orders_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_vendor_orders_customer_order" FOREIGN KEY ("customer_order_id") REFERENCES "customer_orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vendor_orders_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_vendor_orders_customer" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "vendor_order_id" uuid NOT NULL,
        "product_id" uuid,
        "product_sku_id" uuid,
        "product_external_id" varchar,
        "product_slug" varchar NOT NULL,
        "product_name" varchar NOT NULL,
        "vendor_external_id" varchar,
        "vendor_name" varchar NOT NULL,
        "variant_external_id" varchar,
        "variant_name" varchar NOT NULL,
        "sku_code" varchar NOT NULL,
        "size" varchar NOT NULL DEFAULT 'Standard',
        "quantity" integer NOT NULL,
        "unit_price" numeric(10,2) NOT NULL,
        "line_total" numeric(10,2) NOT NULL,
        "image_url" varchar,
        CONSTRAINT "PK_order_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_items_vendor_order" FOREIGN KEY ("vendor_order_id") REFERENCES "vendor_orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_order_items_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_order_items_sku" FOREIGN KEY ("product_sku_id") REFERENCES "product_skus"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "payment" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "amount" numeric(10,2) NOT NULL,
        "status" "payment_status_enum" NOT NULL DEFAULT 'pending',
        "gateway" "payment_gateway_enum" NOT NULL DEFAULT 'chapa',
        "reference" varchar NOT NULL,
        "idempotency_key" varchar,
        "user_id" uuid NOT NULL,
        "payment_url" varchar,
        "currency" varchar NOT NULL DEFAULT 'USD',
        "customer_order_id" uuid NOT NULL,
        "gateway_payload" jsonb,
        "verified_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_payment_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_payment_reference" UNIQUE ("reference"),
        CONSTRAINT "UQ_payment_idempotency_key" UNIQUE ("idempotency_key"),
        CONSTRAINT "FK_payment_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_payment_customer_order" FOREIGN KEY ("customer_order_id") REFERENCES "customer_orders"("id") ON DELETE RESTRICT
      )
    `);

    // 15. vendor studio operations: inventory_logs, vendor_notifications, customer_activity_events, vendor_3d_assets, activity_log
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "inventory_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "store_id" uuid NOT NULL,
        "product_id" uuid,
        "variant_id" uuid,
        "product_sku_id" uuid,
        "product_name" varchar NOT NULL,
        "variant_name" varchar NOT NULL,
        "sku_code" varchar NOT NULL,
        "previous_qty" integer NOT NULL,
        "delta" integer NOT NULL,
        "new_qty" integer NOT NULL,
        "reason" "inventory_adjustment_reason_enum" NOT NULL,
        "note" text NOT NULL DEFAULT '',
        "actor_user_id" uuid,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_inventory_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_inventory_logs_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_inventory_logs_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_inventory_logs_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_inventory_logs_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_inventory_logs_sku" FOREIGN KEY ("product_sku_id") REFERENCES "product_skus"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vendor_notifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "store_id" uuid NOT NULL,
        "type" "vendor_notification_type_enum" NOT NULL,
        "title" varchar NOT NULL,
        "message" text NOT NULL,
        "read" boolean NOT NULL DEFAULT false,
        "route_target" varchar,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vendor_notifications_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_vendor_notifications_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_vendor_notifications_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "customer_activity_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "store_id" uuid NOT NULL,
        "customer_name" varchar NOT NULL,
        "action" "customer_activity_action_enum" NOT NULL,
        "product_name" varchar NOT NULL,
        "amount" numeric(10,2),
        "timestamp_label" varchar,
        "is_simulated_demo" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_activity_events_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_customer_activity_events_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_customer_activity_events_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vendor_3d_assets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "external_id" varchar,
        "store_id" uuid NOT NULL,
        "name" varchar NOT NULL,
        "filename" varchar NOT NULL,
        "storage_key" varchar,
        "asset_url" varchar NOT NULL,
        "kind" "asset_kind_enum" NOT NULL DEFAULT 'display',
        "byte_length" integer NOT NULL DEFAULT 0,
        "validation_report" jsonb,
        "linked_product_ids" jsonb NOT NULL DEFAULT '[]',
        "is_built_in_preset" boolean NOT NULL DEFAULT false,
        "uploaded_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vendor_3d_assets_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_vendor_3d_assets_external_id" UNIQUE ("external_id"),
        CONSTRAINT "FK_vendor_3d_assets_store" FOREIGN KEY ("store_id") REFERENCES "store"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "activity_log" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "type" "activity_log_type_enum" NOT NULL DEFAULT 'info',
        "message" varchar NOT NULL,
        "actorId" varchar,
        "actorRole" varchar,
        "context" varchar,
        "metadata" json,
        "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PK_activity_log_id" PRIMARY KEY ("id")
      )
    `);

    // Indexes for common query paths
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_products_store_status" ON "products" ("store_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_products_category_status" ON "products" ("category_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_product_skus_product_variant" ON "product_skus" ("product_id", "variant_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_vendor_orders_store_status" ON "vendor_orders" ("store_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_customer_orders_user" ON "customer_orders" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_payment_order" ON "payment" ("customer_order_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_reviews_product" ON "product_reviews" ("product_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_questions_product" ON "product_questions" ("product_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_inventory_logs_store" ON "inventory_logs" ("store_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_vendor_notifications_store" ON "vendor_notifications" ("store_id", "read")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_vendor_notifications_store"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_inventory_logs_store"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_questions_product"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_reviews_product"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_payment_order"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_customer_orders_user"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_vendor_orders_store_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_product_skus_product_variant"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_products_category_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_products_store_status"`);

    await queryRunner.query(`DROP TABLE IF EXISTS "vendor_3d_assets"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "customer_activity_events"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vendor_notifications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "inventory_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vendor_orders"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "customer_orders"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "saved_tryon_outfits"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "wearable_garments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "recently_viewed_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "wishlist_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cart_item"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cart"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "comment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "product_questions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "product_reviews"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "product_skus"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "product_variants"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "products"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Category"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vendor_applications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "store"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "saved_addresses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "credentials"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}
