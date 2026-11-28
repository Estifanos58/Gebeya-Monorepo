import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Category, Vec3Json } from './categories';
import { ProductSkus } from './product_skus';
import { ProductVariant } from './product_variant';
import { Store } from './store';
import { Comment } from './comment';
import { ProductReview } from './product_review';
import { ProductQuestion } from './product_question';

export enum ProductStatus {
  PUBLISHED = 'published',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

@Entity({ name: 'products' })
export class Product {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @Column({ unique: true })
  slug: string;

  @Column()
  name: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price: number;

  @Column({ default: 'USD' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  tagline: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  materials: string | null;

  @Column({ name: 'primary_material', type: 'varchar', nullable: true })
  primaryMaterial: string | null;

  @Column({ name: 'color_family', type: 'varchar', nullable: true })
  colorFamily: string | null;

  @Column({ type: 'varchar', nullable: true })
  dimensions: string | null;

  @Column({ name: 'edition_note', type: 'text', nullable: true })
  editionNote: string | null;

  @Column()
  cover: string;

  @Column({ name: 'fallback_tone', type: 'varchar', nullable: true })
  fallbackTone: string | null;

  @Column({ name: 'gallery_images', type: 'jsonb', default: () => "'[]'" })
  galleryImages: string[];

  @Column({ name: 'size_chart', type: 'jsonb', nullable: true })
  sizeChart: Record<string, unknown> | null;

  @Column({ name: 'model_photo_sets', type: 'jsonb', nullable: true })
  modelPhotoSets: Record<string, unknown>[] | null;

  @Column({ name: 'display_model_url', type: 'varchar', nullable: true })
  displayModelUrl: string | null;

  @Column({ name: 'lod_display_model_url', type: 'varchar', nullable: true })
  lodDisplayModelUrl: string | null;

  @Column({ name: 'wearable_model_url', type: 'varchar', nullable: true })
  wearableModelUrl: string | null;

  @Column({ name: 'lod_wearable_model_url', type: 'varchar', nullable: true })
  lodWearableModelUrl: string | null;

  @Column({ name: 'wearable_garment_id', type: 'varchar', nullable: true })
  wearableGarmentId: string | null;

  @Column({ name: 'model_representation', default: 'illustrative' })
  modelRepresentation: string;

  @Column({ name: 'seller_asset_metadata', type: 'jsonb', nullable: true })
  sellerAssetMetadata: Record<string, unknown> | null;

  @Column({ name: 'model_scale', type: 'double precision', nullable: true })
  modelScale: number | null;

  @Column({ name: 'target_dimensions_m', type: 'jsonb', nullable: true })
  targetDimensionsM: Vec3Json | null;

  @Column({ name: 'model_pivot', type: 'jsonb', nullable: true })
  modelPivot: Vec3Json | null;

  @Column({ name: 'model_rotation_y', type: 'double precision', nullable: true })
  modelRotationY: number | null;

  @Column({ name: 'asset_status', type: 'varchar', nullable: true })
  assetStatus: string | null;

  @Column({ name: 'procedural_type', type: 'varchar', nullable: true })
  proceduralType: string | null;

  @Column({ name: 'procedural_studio_model', type: 'varchar', nullable: true })
  proceduralStudioModel: string | null;

  @Column({ name: 'featured_in_3d', default: false })
  featuredIn3D: boolean;

  @Column({ name: 'is_new_arrival', default: false })
  isNewArrival: boolean;

  @Column({ name: 'is_featured_in_atrium', default: false })
  isFeaturedInAtrium: boolean;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  sizes: string[];

  @Column({
    type: 'enum',
    enum: ProductStatus,
    default: ProductStatus.PUBLISHED,
  })
  status: ProductStatus;

  @Column({ name: 'vendor_asset_id', type: 'varchar', nullable: true })
  vendorAssetId: string | null;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @ManyToOne(() => Category, (category) => category.products, { nullable: false })
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @ManyToOne(() => Store, (store) => store.products, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @OneToMany(() => ProductVariant, (variant) => variant.product, { cascade: true })
  variants: ProductVariant[];

  @OneToMany(() => ProductSkus, (sku) => sku.product, { cascade: true })
  skus: ProductSkus[];

  @OneToMany(() => Comment, (comment) => comment.product, { cascade: true })
  comments: Comment[];

  @OneToMany(() => ProductReview, (review) => review.product, { cascade: true })
  reviews: ProductReview[];

  @OneToMany(() => ProductQuestion, (question) => question.product, { cascade: true })
  questions: ProductQuestion[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
