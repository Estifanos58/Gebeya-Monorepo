import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { VendorOrder } from './vendor_order';
import { Product } from './product';
import { ProductSkus } from './product_skus';

@Entity({ name: 'order_items' })
export class OrderItem {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @ManyToOne(() => VendorOrder, (vo) => vo.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vendor_order_id' })
  vendorOrder: VendorOrder;

  @ManyToOne(() => Product, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_id' })
  product: Product | null;

  @ManyToOne(() => ProductSkus, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_sku_id' })
  productSku: ProductSkus | null;

  @Column({ name: 'product_external_id', type: 'varchar', nullable: true })
  productExternalId: string | null;

  @Column({ name: 'product_slug' })
  productSlug: string;

  @Column({ name: 'product_name' })
  productName: string;

  @Column({ name: 'vendor_external_id', type: 'varchar', nullable: true })
  vendorExternalId: string | null;

  @Column({ name: 'vendor_name' })
  vendorName: string;

  @Column({ name: 'variant_external_id', type: 'varchar', nullable: true })
  variantExternalId: string | null;

  @Column({ name: 'variant_name' })
  variantName: string;

  @Column({ name: 'sku_code' })
  skuCode: string;

  @Column({ default: 'Standard' })
  size: string;

  @Column('int')
  quantity: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 10, scale: 2 })
  unitPrice: number;

  @Column({ name: 'line_total', type: 'decimal', precision: 10, scale: 2 })
  lineTotal: number;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl: string | null;
}
