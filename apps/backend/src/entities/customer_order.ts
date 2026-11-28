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
import { User } from './user';
import { VendorOrder } from './vendor_order';
import { Payment } from './payment';

export enum CustomerOrderPaymentStatus {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  SIMULATED_NO_CHARGE = 'simulated_no_charge',
}

@Entity({ name: 'customer_orders' })
export class CustomerOrder {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @Column({ name: 'order_number', unique: true })
  orderNumber: string;

  @ManyToOne(() => User, (user) => user.customerOrders, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column()
  recipient: string;

  @Column()
  email: string;

  @Column({ name: 'contact_info', type: 'varchar', nullable: true })
  contactInfo: string | null;

  @Column()
  city: string;

  @Column()
  address: string;

  @Column({ name: 'delivery_notes', type: 'text', nullable: true })
  deliveryNotes: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({ name: 'shipping_fee', type: 'decimal', precision: 10, scale: 2, default: 0 })
  shippingFee: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ default: 'USD' })
  currency: string;

  @Column({ name: 'item_count', type: 'int', default: 0 })
  itemCount: number;

  @Column({ name: 'vendor_count', type: 'int', default: 1 })
  vendorCount: number;

  @Column({
    name: 'payment_status',
    type: 'enum',
    enum: CustomerOrderPaymentStatus,
    default: CustomerOrderPaymentStatus.PENDING,
  })
  paymentStatus: CustomerOrderPaymentStatus;

  @Column({ name: 'is_simulated', default: false })
  isSimulated: boolean;

  @Column({ name: 'placed_at_label', type: 'varchar', nullable: true })
  placedAtLabel: string | null;

  @Column({ name: 'placed_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  placedAt: Date;

  @OneToMany(() => VendorOrder, (vo) => vo.customerOrder, { cascade: true })
  vendorOrders: VendorOrder[];

  @OneToMany(() => Payment, (payment) => payment.customerOrder)
  payments: Payment[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
