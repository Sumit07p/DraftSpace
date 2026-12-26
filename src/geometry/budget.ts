import { getCatalogItem } from '../data/catalog';
import type { BudgetConfig, Design } from '../types/design';
import {
  extractUniqueWalls,
  getTotalPlanArea,
  isSingleRectPlan,
} from './polygon';
import { getRoomArea } from './room';

export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  wallRatePerSqm: 350,
  floorRatePerSqm: 1200,
  itemPriceOverrides: {},
};

export interface FurnitureBudgetLine {
  catalogId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface BudgetBreakdown {
  wallRatePerSqm: number;
  floorRatePerSqm: number;
  floorArea: number;
  floorCost: number;
  wallArea: number;
  wallCost: number;
  furnitureLines: FurnitureBudgetLine[];
  furnitureTotal: number;
  grandTotal: number;
}

export function getEffectiveBudgetConfig(design: Pick<Design, 'budget'>): BudgetConfig {
  const raw = design.budget;
  return {
    wallRatePerSqm:
      raw && Number.isFinite(raw.wallRatePerSqm) && raw.wallRatePerSqm >= 0
        ? raw.wallRatePerSqm
        : DEFAULT_BUDGET_CONFIG.wallRatePerSqm,
    floorRatePerSqm:
      raw && Number.isFinite(raw.floorRatePerSqm) && raw.floorRatePerSqm >= 0
        ? raw.floorRatePerSqm
        : DEFAULT_BUDGET_CONFIG.floorRatePerSqm,
    itemPriceOverrides: raw?.itemPriceOverrides ?? {},
  };
}

/**
 * Computes an estimated interior renovation & furnishing budget in Indian Rupees (INR).
 * Accounts for floor area, net wall area minus doors/windows, and editable item prices.
 */
export function computeDesignBudget(design: Design): BudgetBreakdown {
  const config = getEffectiveBudgetConfig(design);
  const singleRect = isSingleRectPlan(design.rooms);

  const floorArea = singleRect
    ? getRoomArea(design.room)
    : getTotalPlanArea(design.rooms);

  const grossWallArea = singleRect
    ? 2 * (design.room.length + design.room.width) * design.room.height
    : extractUniqueWalls(design.rooms).reduce(
        (sum, wall) => sum + wall.span * design.room.height * (wall.shared ? 2 : 1),
        0,
      );

  const openingsArea = singleRect
    ? design.room.openings.reduce((sum, op) => sum + op.width * op.height, 0)
    : 0;

  const wallArea = Math.max(0, grossWallArea - openingsArea);
  const floorCost = Math.round(floorArea * config.floorRatePerSqm);
  const wallCost = Math.round(wallArea * config.wallRatePerSqm);

  const grouped = new Map<string, FurnitureBudgetLine>();
  for (const item of design.items) {
    const existing = grouped.get(item.catalogId);
    const override = config.itemPriceOverrides[item.catalogId];
    const unitPrice =
      typeof override === 'number' && Number.isFinite(override) && override >= 0
        ? Math.round(override)
        : (getCatalogItem(item.catalogId)?.price ?? 0);

    if (existing) {
      existing.quantity += 1;
      existing.subtotal = existing.quantity * existing.unitPrice;
    } else {
      grouped.set(item.catalogId, {
        catalogId: item.catalogId,
        name: item.name,
        quantity: 1,
        unitPrice,
        subtotal: unitPrice,
      });
    }
  }

  const furnitureLines = Array.from(grouped.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const furnitureTotal = furnitureLines.reduce((sum, line) => sum + line.subtotal, 0);

  return {
    wallRatePerSqm: config.wallRatePerSqm,
    floorRatePerSqm: config.floorRatePerSqm,
    floorArea,
    floorCost,
    wallArea,
    wallCost,
    furnitureLines,
    furnitureTotal,
    grandTotal: floorCost + wallCost + furnitureTotal,
  };
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatINRForPdf(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-IN')}`;
}
