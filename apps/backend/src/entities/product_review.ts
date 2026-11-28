import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Product } from './product';
import { User } from './user';

@Entity({ name: 'product_reviews' })
export class ProductReview {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Product, (product) => product.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @ManyToOne(() => User, (user) => user.reviews, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ name: 'author_name' })
  authorName: string;

  @Column({ type: 'int' })
  rating: number;

  @Column()
  title: string;

  @Column({ type: 'text' })
  comment: string;

  @Column({ name: 'verified_purchase', default: false })
  verifiedPurchase: boolean;

  @Column({ name: 'is_simulated_demo', default: false })
  isSimulatedDemo: boolean;

  @Column({ name: 'created_at_label', type: 'varchar', nullable: true })
  createdAtLabel: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
