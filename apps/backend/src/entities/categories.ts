import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Product } from './product';

export interface Vec3Json {
  x: number;
  y: number;
  z: number;
}

@Entity({ name: 'Category' })
export class Category {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @Column({ unique: true })
  slug: string;

  @Column({ name: 'name' })
  name: string;

  @Column({ name: 'short_label', type: 'varchar', nullable: true })
  shortLabel: string | null;

  @Column({ type: 'varchar', nullable: true })
  tagline: string | null;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'accent_hex', type: 'varchar', nullable: true })
  accentHex: string | null;

  @Column({ name: 'banner_image', type: 'varchar', nullable: true })
  bannerImage: string | null;

  @Column({ name: 'gateway_position', type: 'jsonb', nullable: true })
  gatewayPosition: Vec3Json | null;

  @Column({ name: 'gateway_rotation_y', type: 'double precision', default: 0 })
  gatewayRotationY: number;

  @Column({ name: 'gateway_camera_position', type: 'jsonb', nullable: true })
  gatewayCameraPosition: Vec3Json | null;

  @Column({ name: 'gateway_camera_target', type: 'jsonb', nullable: true })
  gatewayCameraTarget: Vec3Json | null;

  @OneToMany(() => Product, (product) => product.category)
  products: Product[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
