import { describe, expect, it } from 'vitest';
import { createDesignFromTemplate } from '../../data/templates';
import {
  computeDesignBudget,
  formatINR,
  formatINRForPdf,
} from '../budget';

describe('budget estimate calculator (INR)', () => {
  it('computes floor, net wall (minus openings), and furniture estimate accurately', () => {
    const design = createDesignFromTemplate('living');
    design.items = [
      {
        id: 'i1',
        catalogId: 'sofa-3-seater',
        name: '3-Seater Sofa',
        x: 0,
        z: 0,
        rotationY: 0,
        width: 2.1,
        depth: 0.9,
        height: 0.82,
        color: '#6E7F8A',
      },
      {
        id: 'i2',
        catalogId: 'dining-chair',
        name: 'Dining Chair',
        x: 1,
        z: 1,
        rotationY: 0,
        width: 0.48,
        depth: 0.5,
        height: 0.84,
        color: '#8B6D4E',
      },
      {
        id: 'i3',
        catalogId: 'dining-chair',
        name: 'Dining Chair',
        x: 1.6,
        z: 1,
        rotationY: 0,
        width: 0.48,
        depth: 0.5,
        height: 0.84,
        color: '#8B6D4E',
      },
    ];

    const b = computeDesignBudget(design);
    expect(b.floorArea).toBeCloseTo(5.5 * 4.5, 4);
    expect(b.wallArea).toBeLessThan(2 * (5.5 + 4.5) * 2.8); // openings subtracted
    expect(b.furnitureLines).toHaveLength(2);
    expect(b.furnitureTotal).toBe(32000 + 3600 * 2);
    expect(b.grandTotal).toBe(b.floorCost + b.wallCost + b.furnitureTotal);
  });

  it('respects user overrides for rates and item prices', () => {
    const design = createDesignFromTemplate('blank');
    design.budget = {
      wallRatePerSqm: 500,
      floorRatePerSqm: 2000,
      itemPriceOverrides: { 'coffee-table': 9999 },
    };
    design.items = [
      {
        id: 'c1',
        catalogId: 'coffee-table',
        name: 'Coffee Table',
        x: 0,
        z: 0,
        rotationY: 0,
        width: 1.2,
        depth: 0.65,
        height: 0.42,
        color: '#A98359',
      },
    ];

    const b = computeDesignBudget(design);
    expect(b.floorCost).toBe(Math.round(20 * 2000));
    expect(b.furnitureTotal).toBe(9999);
    expect(formatINR(124500)).toBe('₹1,24,500');
    expect(formatINRForPdf(124500)).toBe('Rs. 1,24,500');
  });
});
