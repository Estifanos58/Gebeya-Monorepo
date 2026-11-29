import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store';

export enum VendorNotificationType {
  ORDER = 'order',
  LOW_STOCK = 'low_stock',
  ASSET = 'asset',
  STORE = 'store',
}

@Entity({ name: 'vendor_notifications' })
export class VendorNotification {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Store, (store) => store.notifications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ type: 'enum', enum: VendorNotificationType })
  type: VendorNotificationType;

  @Column()
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ default: false })
  read: boolean;

  @Column({ name: 'route_target', type: 'varchar', nullable: true })
  routeTarget: string | null;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
