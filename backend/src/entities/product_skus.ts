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
import { ProductVariant } from './product_variant';
import { CartItem } from './cart_item';

@Entity({ name: 'product_skus' })
export class ProductSkus {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Product, (product) => product.skus, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @ManyToOne(() => ProductVariant, (variant) => variant.skus, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'variant_id' })
  variant: ProductVariant | null;

  @OneToMany(() => CartItem, (item) => item.productSku)
  cartItems: CartItem[];

  @Column({ name: 'size', type: 'varchar', default: 'Standard' })
  size: string;

  @Column({ name: 'price', type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ name: 'quantity', type: 'int', default: 0 })
  quantity: number;

  @Column({ name: 'reserved_quantity', type: 'int', default: 0 })
  reservedQuantity: number;

  @Column({ name: 'color', type: 'varchar' })
  color: string;

  @Column({ name: 'sku_code', type: 'varchar', unique: true, nullable: true })
  skuCode: string | null;

  @Column({ name: 'low_stock_threshold', type: 'int', default: 3 })
  lowStockThreshold: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'prev_price', type: 'decimal', precision: 10, scale: 2, nullable: true })
  prevPrice: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
