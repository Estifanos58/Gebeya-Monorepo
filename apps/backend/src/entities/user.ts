import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Cart } from './cart';
import { Credentials } from './credentials';
import { Comment } from './comment';
import { Store } from './store';
import { Payment } from './payment';
import { SavedAddress } from './saved_address';
import { VendorApplication } from './vendor_application';
import { CustomerOrder } from './customer_order';
import { WishlistItem } from './wishlist_item';
import { RecentlyViewedItem } from './recently_viewed_item';
import { SavedTryOnOutfit } from './saved_tryon_outfit';
import { ProductReview } from './product_review';
import { ProductQuestion } from './product_question';

export enum UserRole {
  ADMIN = 'admin',
  CUSTOMER = 'customer',
  VENDOR = 'vendor',
  MERCHANT = 'merchant', // Legacy alias preserved for backward compatibility
  DELIVERY = 'delivery',
}

@Entity({ name: 'users' })
export class User {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @Column({ unique: true })
  email: string;

  @Column({ name: 'first_name' })
  firstName: string;

  @Column({ name: 'last_name' })
  lastName: string;

  @Column({ name: 'display_name', type: 'varchar', nullable: true })
  displayName: string | null;

  @Column({ name: 'avatar_initials', type: 'varchar', length: 8, nullable: true })
  avatarInitials: string | null;

  @Column({ default: true })
  isActive: boolean;

  @Column({ name: 'joined_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  joinedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.CUSTOMER })
  role: UserRole;

  @Column({ name: 'phone_number', type: 'varchar', nullable: true })
  phoneNumber: string | null;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  @Column({ name: 'profile_picture', type: 'varchar', nullable: true })
  profilePicture: string | null;

  @Column({ type: 'int', nullable: true })
  age: number | null;

  @Column({ name: 'is_email_verified', default: false })
  isEmailVerified: boolean;

  @Column({ name: 'banned', default: false })
  banned: boolean;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @OneToOne(() => Credentials, (credentials) => credentials.user, {
    onDelete: 'CASCADE',
    cascade: true,
  })
  credentials: Credentials;

  @OneToMany(() => SavedAddress, (addr) => addr.user, { cascade: true })
  savedAddresses: SavedAddress[];

  @OneToMany(() => VendorApplication, (app) => app.user)
  vendorApplications: VendorApplication[];

  @OneToOne(() => Store, (store) => store.user, { nullable: true })
  store: Store | null;

  @OneToMany(() => Cart, (cart) => cart.user, { cascade: true })
  carts: Cart[];

  @OneToMany(() => CustomerOrder, (order) => order.user)
  customerOrders: CustomerOrder[];

  @OneToMany(() => Payment, (payment) => payment.user)
  payments: Payment[];

  @OneToMany(() => Comment, (comment) => comment.user)
  comments: Comment[];

  @OneToMany(() => ProductReview, (review) => review.user)
  reviews: ProductReview[];

  @OneToMany(() => ProductQuestion, (question) => question.user)
  questions: ProductQuestion[];

  @OneToMany(() => WishlistItem, (item) => item.user)
  wishlistItems: WishlistItem[];

  @OneToMany(() => RecentlyViewedItem, (item) => item.user)
  recentlyViewedItems: RecentlyViewedItem[];

  @OneToMany(() => SavedTryOnOutfit, (outfit) => outfit.user)
  savedOutfits: SavedTryOnOutfit[];
}
