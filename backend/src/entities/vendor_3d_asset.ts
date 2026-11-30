import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store';

export enum AssetKind {
  DISPLAY = 'display',
  WEARABLE = 'wearable',
  AVATAR = 'avatar',
}

@Entity({ name: 'vendor_3d_assets' })
export class Vendor3dAsset {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'external_id', type: 'varchar', unique: true, nullable: true })
  externalId: string | null;

  @ManyToOne(() => Store, (store) => store.assets3d, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @Column()
  name: string;

  @Column()
  filename: string;

  @Column({ name: 'storage_key', type: 'varchar', nullable: true })
  storageKey: string | null;

  @Column({ name: 'storage_provider', type: 'varchar', default: 'local' })
  storageProvider: 'local' | 'cloudinary';

  @Column({ name: 'public_id', type: 'varchar', nullable: true })
  publicId: string | null;

  @Column({ name: 'asset_url' })
  assetUrl: string;

  @Column({ type: 'enum', enum: AssetKind, default: AssetKind.DISPLAY })
  kind: AssetKind;

  @Column({ name: 'byte_length', type: 'int', default: 0 })
  byteLength: number;

  @Column({ name: 'validation_report', type: 'jsonb', nullable: true })
  validationReport: Record<string, unknown> | null;

  @Column({ name: 'linked_product_ids', type: 'jsonb', default: () => "'[]'" })
  linkedProductIds: string[];

  @Column({ name: 'is_built_in_preset', default: false })
  isBuiltInPreset: boolean;

  @CreateDateColumn({ name: 'uploaded_at' })
  uploadedAt: Date;
}
