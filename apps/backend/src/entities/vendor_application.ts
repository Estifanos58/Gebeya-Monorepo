import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user';
import { Store } from './store';

export enum VendorApplicationStatus {
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  CHANGES_REQUESTED = 'changes_requested',
  REJECTED = 'rejected',
}

@Entity({ name: 'vendor_applications' })
export class VendorApplication {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => User, (user) => user.vendorApplications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'store_name' })
  storeName: string;

  @Column({ name: 'store_slug', unique: true })
  storeSlug: string;

  @Column()
  origin: string;

  @Column()
  founded: string;

  @Column()
  tagline: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  categories: string[];

  @Column()
  email: string;

  @Column()
  phone: string;

  @Column({ name: 'business_reg_number' })
  businessRegNumber: string;

  @Column({ name: 'lead_time_days', type: 'int', default: 3 })
  leadTimeDays: number;

  @Column({ name: 'return_policy', type: 'text' })
  returnPolicy: string;

  @Column({ name: 'primary_color' })
  primaryColor: string;

  @Column({ name: 'secondary_color' })
  secondaryColor: string;

  @Column({ name: 'logo_url', type: 'text' })
  logoUrl: string;

  @Column({ name: 'banner_url', type: 'text' })
  bannerUrl: string;

  @Column({ name: 'showroom_template', default: 'general-retail' })
  showroomTemplate: string;

  @Column({
    type: 'enum',
    enum: VendorApplicationStatus,
    default: VendorApplicationStatus.PENDING_REVIEW,
  })
  status: VendorApplicationStatus;

  @Column({ name: 'review_notes', type: 'text', nullable: true })
  reviewNotes: string | null;

  @Column({ name: 'reviewed_by_user_id', type: 'uuid', nullable: true })
  reviewedByUserId: string | null;

  @Column({ name: 'submitted_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  submittedAt: Date;

  @Column({ name: 'reviewed_at', type: 'timestamp', nullable: true })
  reviewedAt: Date | null;

  @ManyToOne(() => Store, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'store_id' })
  store: Store | null;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
