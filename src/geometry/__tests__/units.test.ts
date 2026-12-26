import { describe, expect, it } from 'vitest';
import {
  feetToMetres,
  formatArea,
  formatLength,
  metresToFeet,
} from '../units';

describe('units geometry helpers', () => {
  it('converts metres to feet and back accurately', () => {
    const metres = 4.5;
    const feet = metresToFeet(metres);
    expect(feet).toBeCloseTo(14.7638, 3);
    expect(feetToMetres(feet)).toBeCloseTo(metres, 6);
  });

  it('formats lengths in metres and feet', () => {
    expect(formatLength(5, 'm')).toBe('5.00 m');
    expect(formatLength(1, 'ft')).toBe('3.28 ft');
    expect(formatLength(3.25, 'm', 1)).toBe('3.3 m');
  });

  it('formats areas in square metres and square feet', () => {
    expect(formatArea(20, 'm')).toBe('20.0 m²');
    expect(formatArea(20, 'ft')).toBe('215.3 sq ft');
  });

  it('guards against non-finite values', () => {
    expect(formatLength(Number.NaN, 'm')).toBe('0.00 m');
    expect(formatArea(Number.POSITIVE_INFINITY, 'ft')).toBe('0.0 sq ft');
  });
});
