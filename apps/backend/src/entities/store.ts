import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user';
import { Product } from './product';
import { Comment } from './comment';
import { VendorOrder } from './vendor_order';
import { InventoryLog } from './inventory_log';
import { VendorNotification } from './vendor_notification';
import { CustomerActivityEvent } from './customer_activity_event';
import { Vendor3dAsset } from './vendor_3d_asset';
import { WearableGarment } from './wearable_garment';

@Entity({ name: 'store' })
export class Store {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @Column({ unique: true })
  slug: string;

  @Column({ name: 'name' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  tagline: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', nullable: true })
  origin: string | null;

  @Column({ type: 'varchar', nullable: true })
  founded: string | null;

  @Column({ name: 'logo_url', type: 'text', nullable: true })
  logoUrl: string | null;

  @Column({ name: 'banner_url', type: 'text', nullable: true })
  bannerUrl: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  categories: string[];

  @Column({ name: 'primary_color', type: 'varchar', nullable: true })
  primaryColor: string | null;

  @Column({ name: 'secondary_color', type: 'varchar', nullable: true })
  secondaryColor: string | null;

  @Column({ name: 'showroom_enabled', default: true })
  showroomEnabled: boolean;

  @Column({ name: 'showroom_template', default: 'general-retail' })
  showroomTemplate: string;

  @Column({ name: 'featured_product_ids', type: 'jsonb', default: () => "'[]'" })
  featuredProductIds: string[];

  @Column({ name: 'is_featured_in_atrium', default: false })
  isFeaturedInAtrium: boolean;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  isVerified: boolean;

  @Column({ name: 'verification_note', type: 'text', nullable: true })
  verificationNote: string | null;

  @Column({ name: 'banned', type: 'boolean', default: false })
  banned: boolean;

  @Column({ name: 'ban_reason', type: 'text', nullable: true })
  banReason: string | null;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ name: 'location', type: 'varchar', nullable: true })
  location: string | null;

  @Column({ name: 'phone_number', type: 'varchar', nullable: true })
  phoneNumber: string | null;

  @Column({ name: 'business_reg_number', type: 'varchar', nullable: true })
  businessRegNumber: string | null;

  @Column({ name: 'lead_time_days', type: 'int', default: 3 })
  leadTimeDays: number;

  @Column({ name: 'return_policy', type: 'text', nullable: true })
  returnPolicy: string | null;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @OneToOne(() => User, (user) => user.store, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @OneToMany(() => Product, (product) => product.store)
  products: Product[];

  @OneToMany(() => Comment, (comment) => comment.store)
  comments: Comment[];

  @OneToMany(() => VendorOrder, (order) => order.store)
  vendorOrders: VendorOrder[];

  @OneToMany(() => InventoryLog, (log) => log.store)
  inventoryLogs: InventoryLog[];

  @OneToMany(() => VendorNotification, (notif) => notif.store)
  notifications: VendorNotification[];

  @OneToMany(() => CustomerActivityEvent, (evt) => evt.store)
  activityEvents: CustomerActivityEvent[];

  @OneToMany(() => Vendor3dAsset, (asset) => asset.store)
  assets3d: Vendor3dAsset[];

  @OneToMany(() => WearableGarment, (garment) => garment.store)
  wearableGarments: WearableGarment[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
