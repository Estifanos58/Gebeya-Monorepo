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
import { Product } from './product';
import { ProductSkus } from './product_skus';

@Entity({ name: 'product_variants' })
export class ProductVariant {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Product, (product) => product.variants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column()
  name: string;

  @Column({ name: 'swatch_hex' })
  swatchHex: string;

  @Column({ name: 'three_tint_hex' })
  threeTintHex: string;

  @Column({ name: 'price_delta', type: 'decimal', precision: 10, scale: 2, default: 0 })
  priceDelta: number;

  @Column({ name: 'in_stock', default: true })
  inStock: boolean;

  @Column({ name: 'stock_quantity', type: 'int', default: 0 })
  stockQuantity: number;

  @Column({ name: 'sku_code', type: 'varchar', nullable: true })
  skuCode: string | null;

  @Column({ name: 'low_stock_threshold', type: 'int', default: 3 })
  lowStockThreshold: number;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @OneToMany(() => ProductSkus, (sku) => sku.variant, { cascade: true })
  skus: ProductSkus[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
