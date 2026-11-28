import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from './product';
import { Store } from './store';

@Entity({ name: 'wearable_garments' })
export class WearableGarment {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true })
  externalId: string;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @ManyToOne(() => Store, (store) => store.wearableGarments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'product_slug' })
  productSlug: string;

  @Column()
  name: string;

  @Column({ name: 'category_slug' })
  categorySlug: string;

  @Column({ name: 'garment_slot' })
  garmentSlot: string;

  @Column({ name: 'default_variant_id' })
  defaultVariantId: string;

  @Column({ name: 'default_size' })
  defaultSize: string;

  @Column({ name: 'available_sizes', type: 'jsonb', default: () => "'[]'" })
  availableSizes: string[];

  @Column({ name: 'is_curated', default: true })
  isCurated: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
