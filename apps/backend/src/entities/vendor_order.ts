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
import { CustomerOrder } from './customer_order';
import { Store } from './store';
import { User } from './user';
import { OrderItem } from './order_item';

export enum OrderFulfillmentStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  PACKED = 'packed',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

export interface OrderTimelineEntryJson {
  status: string;
  at: string;
  note: string;
}

@Entity({ name: 'vendor_orders' })
export class VendorOrder {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => CustomerOrder, (co) => co.vendorOrders, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_order_id' })
  customerOrder: CustomerOrder;

  @Column({ name: 'order_number' })
  orderNumber: string;

  @ManyToOne(() => Store, (store) => store.vendorOrders, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column({ name: 'vendor_name' })
  vendorName: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'customer_id' })
  customer: User | null;

  @Column({ name: 'customer_external_id', type: 'varchar', nullable: true })
  customerExternalId: string | null;

  @Column({ name: 'customer_name' })
  customerName: string;

  @Column({ name: 'customer_email' })
  customerEmail: string;

  @Column({ name: 'contact_info', type: 'varchar', nullable: true })
  contactInfo: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_delivery_user_id' })
  assignedDeliveryUser: User | null;

  @Column()
  city: string;

  @Column()
  address: string;

  @Column({ name: 'delivery_notes', type: 'text', nullable: true })
  deliveryNotes: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({
    type: 'enum',
    enum: OrderFulfillmentStatus,
    default: OrderFulfillmentStatus.PENDING,
  })
  status: OrderFulfillmentStatus;

  @Column({ name: 'tracking_number', type: 'varchar', nullable: true })
  trackingNumber: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: OrderTimelineEntryJson[];

  @Column({ name: 'is_simulated', default: false })
  isSimulated: boolean;

  @Column({ name: 'placed_at_label', type: 'varchar', nullable: true })
  placedAtLabel: string | null;

  @Column({ name: 'placed_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  placedAt: Date;

  @OneToMany(() => OrderItem, (item) => item.vendorOrder, { cascade: true })
  items: OrderItem[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
