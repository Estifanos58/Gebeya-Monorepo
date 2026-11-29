import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user';
import { CustomerOrder } from './customer_order';

export enum PaymentStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
}

export enum PaymentGateway {
  CHAPA = 'chapa',
  STRIPE = 'stripe',
  FLUTTERWAVE = 'flutterwave',
}

@Entity({ name: 'payment' })
@Index(['user', 'customerOrder', 'idempotencyKey'], {
  unique: true,
  where: '"idempotency_key" IS NOT NULL',
})
export class Payment {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'amount' })
  amount: number;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Column({ type: 'enum', enum: PaymentGateway, default: PaymentGateway.CHAPA })
  gateway: PaymentGateway;

  @Column({ name: 'reference', unique: true })
  reference: string;

  @Column({ name: 'idempotency_key', type: 'varchar', nullable: true })
  idempotencyKey: string | null;

  @ManyToOne(() => User, (user) => user.payments, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'payment_url', type: 'varchar', nullable: true })
  paymentUrl: string | null;

  @Column({ name: 'currency', default: 'USD' })
  currency: string;

  @ManyToOne(() => CustomerOrder, (order) => order.payments, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_order_id' })
  customerOrder: CustomerOrder;

  @Column({ name: 'gateway_payload', type: 'jsonb', nullable: true })
  gatewayPayload: Record<string, unknown> | null;

  @Column({ name: 'verified_at', type: 'timestamp', nullable: true })
  verifiedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
