import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store';

export enum CustomerActivityAction {
  PURCHASED = 'purchased',
  WISHLISTED = 'wishlisted',
  VIEWED_3D = 'viewed_3d',
  ADDED_TO_BAG = 'added_to_bag',
}

@Entity({ name: 'customer_activity_events' })
export class CustomerActivityEvent {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Store, (store) => store.activityEvents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'customer_name' })
  customerName: string;

  @Column({ type: 'enum', enum: CustomerActivityAction })
  action: CustomerActivityAction;

  @Column({ name: 'product_name' })
  productName: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  amount: number | null;

  @Column({ name: 'timestamp_label', type: 'varchar', nullable: true })
  timestampLabel: string | null;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
