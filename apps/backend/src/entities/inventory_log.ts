import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store';
import { Product } from './product';
import { ProductVariant } from './product_variant';
import { ProductSkus } from './product_skus';

export enum InventoryAdjustmentReason {
  RESTOCK = 'restock',
  ORDER_PLACED = 'order_placed',
  MANUAL_ADJUSTMENT = 'manual_adjustment',
  RETURN = 'return',
  DAMAGED = 'damaged',
}

@Entity({ name: 'inventory_logs' })
export class InventoryLog {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Store, (store) => store.inventoryLogs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @ManyToOne(() => Product, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_id' })
  product: Product | null;

  @ManyToOne(() => ProductVariant, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'variant_id' })
  variant: ProductVariant | null;

  @ManyToOne(() => ProductSkus, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_sku_id' })
  productSku: ProductSkus | null;

  @Column({ name: 'product_name' })
  productName: string;

  @Column({ name: 'variant_name' })
  variantName: string;

  @Column({ name: 'sku_code' })
  skuCode: string;

  @Column({ name: 'previous_qty', type: 'int' })
  previousQty: number;

  @Column({ type: 'int' })
  delta: number;

  @Column({ name: 'new_qty', type: 'int' })
  newQty: number;

  @Column({ type: 'enum', enum: InventoryAdjustmentReason })
  reason: InventoryAdjustmentReason;

  @Column({ type: 'text', default: '' })
  note: string;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId: string | null;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
