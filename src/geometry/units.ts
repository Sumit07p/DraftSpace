import type { LengthUnit } from '../types/design';

export const METRES_TO_FEET = 3.280839895013123;
export const SQ_METRES_TO_SQ_FEET = METRES_TO_FEET * METRES_TO_FEET;

export function metresToFeet(metres: number): number {
  return metres * METRES_TO_FEET;
}

export function feetToMetres(feet: number): number {
  return feet / METRES_TO_FEET;
}

export function formatLength(
  metres: number,
  unit: LengthUnit,
  decimals = 2,
): string {
  if (!Number.isFinite(metres)) {
    return unit === 'ft' ? '0.00 ft' : '0.00 m';
  }
  const value = unit === 'ft' ? metresToFeet(metres) : metres;
  return `${value.toFixed(decimals)} ${unit}`;
}

export function formatArea(sqMetres: number, unit: LengthUnit): string {
  if (!Number.isFinite(sqMetres)) {
    return unit === 'ft' ? '0.0 sq ft' : '0.0 m²';
  }
  if (unit === 'ft') {
    return `${(sqMetres * SQ_METRES_TO_SQ_FEET).toFixed(1)} sq ft`;
  }
  return `${sqMetres.toFixed(1)} m²`;
}
