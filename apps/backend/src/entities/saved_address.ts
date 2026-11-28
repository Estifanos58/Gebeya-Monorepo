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

@Entity({ name: 'saved_addresses' })
export class SavedAddress {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => User, (user) => user.savedAddresses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  label: string;

  @Column()
  recipient: string;

  @Column()
  phone: string;

  @Column()
  city: string;

  @Column({ name: 'sub_city' })
  subCity: string;

  @Column({ name: 'street_address' })
  streetAddress: string;

  @Column({ name: 'postal_code', type: 'varchar', nullable: true })
  postalCode: string | null;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
