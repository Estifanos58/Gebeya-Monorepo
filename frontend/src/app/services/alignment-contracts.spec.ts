import { TestBed } from '@angular/core/testing';
import { AuthStore, MIN_PASSWORD_LENGTH, splitFullName } from './auth-store';
import { LocalMockInventoryGateway } from './marketplace-api';
import { Product, resolveProductSku } from '../models/marketplace';

describe('Frontend–Backend Contract Alignment', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('splits full name into firstName and lastName consistently with backend', () => {
    expect(splitFullName('Selamawit Bekele')).toEqual({
      firstName: 'Selamawit',
      lastName: 'Bekele',
    });
    expect(splitFullName('Tigist')).toEqual({ firstName: 'Tigist', lastName: '' });
    expect(splitFullName('Abebe Bikila Tadesse')).toEqual({
      firstName: 'Abebe',
      lastName: 'Bikila Tadesse',
    });
  });

  it('enforces minimum 8-character passwords and supports email OTP verification', () => {
    const auth = TestBed.inject(AuthStore);
    const shortRes = auth.signUp({
      name: 'Tigist Abebe',
      email: 'tigist@gebeya.demo',
      password: 'short',
      phone: '+251 911 111 111',
      role: 'customer',
    });
    expect(shortRes.ok).toBe(false);
    expect(shortRes.error).toContain(String(MIN_PASSWORD_LENGTH));

    const okRes = auth.signUp({
      name: 'Tigist Abebe',
      email: 'tigist@gebeya.demo',
      password: 'password123',
      phone: '+251 911 111 111',
      role: 'customer',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.user?.isEmailVerified).toBe(false);
    expect(okRes.user?.firstName).toBe('Tigist');
    expect(okRes.user?.lastName).toBe('Abebe');

    const badOtp = auth.verifyEmailOtp(123);
    expect(badOtp.ok).toBe(false);

    const goodOtp = auth.verifyEmailOtp(123456);
    expect(goodOtp.ok).toBe(true);
    expect(goodOtp.user?.isEmailVerified).toBe(true);
  });

  it('updates profile name/phone without mutating email', () => {
    const auth = TestBed.inject(AuthStore);
    auth.signInAsDemo('customer');
    const beforeEmail = auth.currentUser()!.email;

    const res = auth.updateProfile({
      name: 'Selamawit B.',
      phone: '+251 911 999 000',
    });
    expect(res.ok).toBe(true);
    expect(res.user?.name).toBe('Selamawit B.');
    expect(res.user?.email).toBe(beforeEmail);
  });

  it('auto-defaults first saved address and promotes next address when default is deleted', () => {
    const auth = TestBed.inject(AuthStore);
    auth.signUp({
      name: 'Address Tester',
      email: 'addr@gebeya.demo',
      password: 'password123',
      phone: '+251 911 222 333',
      role: 'customer',
    });

    const first = auth.saveAddress({
      label: 'Home',
      recipient: 'Address Tester',
      phone: '+251 911 222 333',
      city: 'Addis Ababa',
      subCity: 'Bole',
      streetAddress: 'Road 1',
      isDefault: false,
    });
    expect(first?.isDefault).toBe(true);

    const second = auth.saveAddress({
      label: 'Office',
      recipient: 'Address Tester',
      phone: '+251 911 222 333',
      city: 'Addis Ababa',
      subCity: 'Kirkos',
      streetAddress: 'Road 2',
      isDefault: false,
    });
    expect(second?.isDefault).toBe(false);

    auth.deleteAddress(first!.id);
    expect(auth.currentUser()?.savedAddresses[0].id).toBe(second!.id);
    expect(auth.currentUser()?.savedAddresses[0].isDefault).toBe(true);
  });

  it('resolves (product, variantId, size) to backend ProductSku id', () => {
    const product = {
      id: 'prod-1',
      slug: 'coat',
      name: 'Coat',
      vendorId: 'vendor-1',
      categorySlug: 'fashion',
      price: 480,
      currency: 'USD',
      tagline: '',
      description: '',
      materials: '',
      primaryMaterial: 'cotton-linen',
      colorFamily: 'ivory-sand',
      dimensions: '',
      editionNote: '',
      imageUrl: '/img.jpg',
      fallbackTone: '#000',
      proceduralType: 'overcoat-mannequin',
      featuredIn3D: true,
      isNewArrival: true,
      isFeaturedInAtrium: true,
      sizes: ['S', 'M'],
      variants: [
        {
          id: 'var-ivory',
          name: 'Raw Ivory',
          swatchHex: '#EAE3D2',
          threeTintHex: '#EAE3D2',
          priceDelta: 0,
          inStock: true,
        },
      ],
      skus: [
        {
          id: 'sku-uuid-s',
          size: 'S',
          color: 'Raw Ivory',
          price: 480,
          quantity: 5,
          reservedQuantity: 0,
          availableQuantity: 5,
          lowStockThreshold: 3,
          isActive: true,
          variantId: 'var-ivory',
        },
        {
          id: 'sku-uuid-m',
          size: 'M',
          color: 'Raw Ivory',
          price: 480,
          quantity: 8,
          reservedQuantity: 0,
          availableQuantity: 8,
          lowStockThreshold: 3,
          isActive: true,
          variantId: 'var-ivory',
        },
      ],
    } as Product;

    expect(resolveProductSku(product, 'var-ivory', 'M')?.id).toBe('sku-uuid-m');
    expect(resolveProductSku(product, 'var-ivory', 'XL')?.id).toBe('sku-uuid-s');
  });

  it('uses SKU-level stock as authoritative when product.skus is present', () => {
    const inventory = TestBed.inject(LocalMockInventoryGateway);
    const product = {
      id: 'prod-sku-auth',
      slug: 'coat-sku',
      name: 'Coat SKU',
      vendorId: 'vendor-1',
      categorySlug: 'fashion',
      price: 480,
      currency: 'USD',
      tagline: '',
      description: '',
      materials: '',
      primaryMaterial: 'cotton-linen',
      colorFamily: 'ivory-sand',
      dimensions: '',
      editionNote: '',
      imageUrl: '/img.jpg',
      fallbackTone: '#000',
      proceduralType: 'overcoat-mannequin',
      featuredIn3D: true,
      isNewArrival: true,
      isFeaturedInAtrium: true,
      sizes: ['S', 'M'],
      variants: [
        {
          id: 'var-ivory',
          name: 'Raw Ivory',
          swatchHex: '#EAE3D2',
          threeTintHex: '#EAE3D2',
          priceDelta: 0,
          inStock: true,
          stockQuantity: 99,
        },
      ],
      skus: [
        {
          id: 'sku-s',
          size: 'S',
          color: 'Raw Ivory',
          price: 480,
          quantity: 2,
          reservedQuantity: 0,
          availableQuantity: 2,
          lowStockThreshold: 3,
          isActive: true,
          variantId: 'var-ivory',
        },
        {
          id: 'sku-m',
          size: 'M',
          color: 'Raw Ivory',
          price: 480,
          quantity: 0,
          reservedQuantity: 0,
          availableQuantity: 0,
          lowStockThreshold: 3,
          isActive: false,
          variantId: 'var-ivory',
        },
      ],
    } as Product;

    const stockS = inventory.getVariantStock(product, 'var-ivory', 'S');
    expect(stockS.inStock).toBe(true);
    expect(stockS.availableQuantity).toBe(2);
    expect(stockS.lowStock).toBe(true);

    const stockM = inventory.getVariantStock(product, 'var-ivory', 'M');
    expect(stockM.inStock).toBe(false);
    expect(stockM.availableQuantity).toBe(0);

    // Targeting specific SKU override does not overwrite other size
    inventory.setVariantStock(product.id, 'var-ivory', 7, 'sku-m');
    expect(inventory.getVariantStock(product, 'var-ivory', 'M').availableQuantity).toBe(7);
    expect(inventory.getVariantStock(product, 'var-ivory', 'S').availableQuantity).toBe(2);
  });
});
