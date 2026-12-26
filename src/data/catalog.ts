/**
 * Single source of truth for furniture items.
 * Adding an item here requires no changes elsewhere in the codebase.
 * All dimensions are stored in metres.
 */

export type FurnitureCategory =
  | 'living'
  | 'bedroom'
  | 'dining'
  | 'kitchen'
  | 'study'
  | 'decor';

export type FurnitureShape =
  | 'sofa'
  | 'armchair'
  | 'ottoman'
  | 'table'
  | 'round-table'
  | 'desk'
  | 'chair'
  | 'bed'
  | 'wardrobe'
  | 'cabinet'
  | 'bookshelf'
  | 'tv-console'
  | 'kitchen-counter'
  | 'kitchen-sink'
  | 'kitchen-stove'
  | 'fridge'
  | 'lamp'
  | 'table-lamp'
  | 'rug'
  | 'plant'
  | 'bench';

export interface CatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  width: number;
  depth: number;
  height: number;
  defaultColor: string;
  colors: readonly string[];
  shape: FurnitureShape;
  /** Rugs lie flat on the floor and do not trigger overlap warnings. */
  isRug?: boolean;
  /** Optional CC0 GLB asset path added in Phase 5. */
  model?: string;
  /** Default estimated price in Indian Rupees (INR). */
  price?: number;
}

export const CATALOG_CATEGORIES: readonly {
  id: FurnitureCategory;
  label: string;
}[] = [
  { id: 'living', label: 'Living' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'dining', label: 'Dining' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'study', label: 'Study' },
  { id: 'decor', label: 'Decor' },
] as const;

export const FURNITURE_CATALOG: readonly CatalogItem[] = [
  // Living (6)
  {
    id: 'sofa-3-seater',
    name: '3-Seater Sofa',
    category: 'living',
    width: 2.1,
    depth: 0.9,
    height: 0.82,
    defaultColor: '#6E7F8A',
    colors: ['#6E7F8A', '#8C7A6B', '#4F635B', '#C6BFB2', '#3B4854'],
    shape: 'sofa',
    price: 32000,
  },
  {
    id: 'sofa-loveseat',
    name: '2-Seater Loveseat',
    category: 'living',
    width: 1.55,
    depth: 0.86,
    height: 0.82,
    defaultColor: '#8C7A6B',
    colors: ['#8C7A6B', '#6E7F8A', '#4F635B', '#C9BFA9', '#7A5448'],
    shape: 'sofa',
    price: 22500,
  },
  {
    id: 'armchair',
    name: 'Lounge Armchair',
    category: 'living',
    width: 0.85,
    depth: 0.85,
    height: 0.8,
    defaultColor: '#B57B4C',
    colors: ['#B57B4C', '#5C6F73', '#8B7D6B', '#D0C8B8', '#3F4F5A'],
    shape: 'armchair',
    price: 11500,
  },
  {
    id: 'coffee-table',
    name: 'Coffee Table',
    category: 'living',
    width: 1.2,
    depth: 0.65,
    height: 0.42,
    defaultColor: '#A98359',
    colors: ['#A98359', '#6B4E35', '#D6D2C9', '#2E3438', '#C6AE8A'],
    shape: 'table',
    price: 7500,
  },
  {
    id: 'tv-console',
    name: 'TV Console',
    category: 'living',
    width: 1.6,
    depth: 0.42,
    height: 0.52,
    defaultColor: '#7A5C43',
    colors: ['#7A5C43', '#B99870', '#E5E7E4', '#2F383D', '#5E5E5E'],
    shape: 'tv-console',
    price: 14000,
  },
  {
    id: 'ottoman',
    name: 'Floor Ottoman',
    category: 'living',
    width: 0.75,
    depth: 0.55,
    height: 0.42,
    defaultColor: '#9C8F7C',
    colors: ['#9C8F7C', '#6E7F8A', '#B57B4C', '#4F635B', '#D2C9B8'],
    shape: 'ottoman',
    price: 4500,
  },

  // Bedroom (5)
  {
    id: 'bed-double',
    name: 'Double Bed',
    category: 'bedroom',
    width: 1.65,
    depth: 2.08,
    height: 0.98,
    defaultColor: '#D9D5CC',
    colors: ['#D9D5CC', '#A8B5BD', '#B8A89A', '#7A8C84', '#5A6770'],
    shape: 'bed',
    price: 28000,
  },
  {
    id: 'bed-single',
    name: 'Single Bed',
    category: 'bedroom',
    width: 1.0,
    depth: 2.0,
    height: 0.9,
    defaultColor: '#C9D2D6',
    colors: ['#C9D2D6', '#D9D5CC', '#B8A89A', '#7A8C84', '#8A7665'],
    shape: 'bed',
    price: 16500,
  },
  {
    id: 'wardrobe',
    name: 'Wardrobe',
    category: 'bedroom',
    width: 1.5,
    depth: 0.6,
    height: 2.1,
    defaultColor: '#DFDDD7',
    colors: ['#DFDDD7', '#B99870', '#7A5C43', '#9EA7AC', '#3E484F'],
    shape: 'wardrobe',
    price: 24000,
  },
  {
    id: 'nightstand',
    name: 'Nightstand',
    category: 'bedroom',
    width: 0.5,
    depth: 0.42,
    height: 0.52,
    defaultColor: '#B99870',
    colors: ['#B99870', '#7A5C43', '#E4E2DC', '#3E484F', '#A0A7A8'],
    shape: 'cabinet',
    price: 3800,
  },
  {
    id: 'dresser',
    name: 'Chest of Drawers',
    category: 'bedroom',
    width: 1.1,
    depth: 0.48,
    height: 0.85,
    defaultColor: '#B99870',
    colors: ['#B99870', '#DFDDD7', '#7A5C43', '#606D75', '#C8C1B4'],
    shape: 'cabinet',
    price: 14500,
  },

  // Dining (4)
  {
    id: 'dining-table-6',
    name: 'Dining Table',
    category: 'dining',
    width: 1.8,
    depth: 0.95,
    height: 0.75,
    defaultColor: '#A98359',
    colors: ['#A98359', '#6B4E35', '#D6D2C9', '#2E3438', '#C6AE8A'],
    shape: 'table',
    price: 21000,
  },
  {
    id: 'dining-table-round',
    name: 'Round Dining Table',
    category: 'dining',
    width: 1.2,
    depth: 1.2,
    height: 0.75,
    defaultColor: '#A98359',
    colors: ['#A98359', '#6B4E35', '#E5E3DD', '#2E3438', '#C6AE8A'],
    shape: 'round-table',
    price: 15500,
  },
  {
    id: 'dining-chair',
    name: 'Dining Chair',
    category: 'dining',
    width: 0.48,
    depth: 0.5,
    height: 0.84,
    defaultColor: '#8B6D4E',
    colors: ['#8B6D4E', '#3A4348', '#B89B74', '#6E7F8A', '#D6D0C4'],
    shape: 'chair',
    price: 3600,
  },
  {
    id: 'sideboard',
    name: 'Dining Sideboard',
    category: 'dining',
    width: 1.5,
    depth: 0.45,
    height: 0.82,
    defaultColor: '#8C6C4F',
    colors: ['#8C6C4F', '#C1A17A', '#E2E4E2', '#3B454B', '#5E6866'],
    shape: 'cabinet',
    price: 18500,
  },

  // Kitchen (5)
  {
    id: 'kitchen-base-unit',
    name: 'Base Cabinet',
    category: 'kitchen',
    width: 0.9,
    depth: 0.62,
    height: 0.9,
    defaultColor: '#E6E9E8',
    colors: ['#E6E9E8', '#5E726A', '#4A5D70', '#B99870', '#394146'],
    shape: 'kitchen-counter',
    price: 12000,
  },
  {
    id: 'kitchen-sink-unit',
    name: 'Sink Unit',
    category: 'kitchen',
    width: 1.0,
    depth: 0.62,
    height: 0.9,
    defaultColor: '#E6E9E8',
    colors: ['#E6E9E8', '#5E726A', '#4A5D70', '#B99870', '#394146'],
    shape: 'kitchen-sink',
    price: 16500,
  },
  {
    id: 'kitchen-stove',
    name: 'Cooktop Range',
    category: 'kitchen',
    width: 0.75,
    depth: 0.62,
    height: 0.9,
    defaultColor: '#C9CFD2',
    colors: ['#C9CFD2', '#2E3438', '#E6E9E8', '#586066'],
    shape: 'kitchen-stove',
    price: 22000,
  },
  {
    id: 'kitchen-fridge',
    name: 'Refrigerator',
    category: 'kitchen',
    width: 0.78,
    depth: 0.7,
    height: 1.85,
    defaultColor: '#CFD5D8',
    colors: ['#CFD5D8', '#2E3438', '#F2F3F1', '#8A9499'],
    shape: 'fridge',
    price: 34000,
  },
  {
    id: 'kitchen-island',
    name: 'Kitchen Island',
    category: 'kitchen',
    width: 1.6,
    depth: 0.85,
    height: 0.9,
    defaultColor: '#E6E9E8',
    colors: ['#E6E9E8', '#5E726A', '#4A5D70', '#7A5C43', '#394146'],
    shape: 'kitchen-counter',
    price: 28500,
  },

  // Study (4)
  {
    id: 'work-desk',
    name: 'Work Desk',
    category: 'study',
    width: 1.4,
    depth: 0.7,
    height: 0.74,
    defaultColor: '#B89B74',
    colors: ['#B89B74', '#7A5C43', '#E8E9E7', '#353C40', '#C9B596'],
    shape: 'desk',
    price: 11000,
  },
  {
    id: 'office-chair',
    name: 'Office Chair',
    category: 'study',
    width: 0.62,
    depth: 0.62,
    height: 0.96,
    defaultColor: '#3D4850',
    colors: ['#3D4850', '#5E6E78', '#8B6D4E', '#5E726A', '#B5AFA4'],
    shape: 'chair',
    price: 8500,
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf',
    category: 'study',
    width: 0.9,
    depth: 0.34,
    height: 1.9,
    defaultColor: '#9E7E5A',
    colors: ['#9E7E5A', '#6B4E35', '#E5E7E4', '#2F383D', '#C4A57B'],
    shape: 'bookshelf',
    price: 9200,
  },
  {
    id: 'filing-cabinet',
    name: 'Filing Cabinet',
    category: 'study',
    width: 0.48,
    depth: 0.56,
    height: 0.7,
    defaultColor: '#8A969C',
    colors: ['#8A969C', '#3B454B', '#E2E5E4', '#B99870'],
    shape: 'cabinet',
    price: 6200,
  },

  // Decor & Lighting (6)
  {
    id: 'floor-lamp',
    name: 'Floor Lamp',
    category: 'decor',
    width: 0.42,
    depth: 0.42,
    height: 1.62,
    defaultColor: '#EAE4D3',
    colors: ['#EAE4D3', '#C9A96E', '#3A4348', '#B8C4C9'],
    shape: 'lamp',
    price: 4200,
  },
  {
    id: 'table-lamp',
    name: 'Accent Lamp',
    category: 'decor',
    width: 0.3,
    depth: 0.3,
    height: 0.48,
    defaultColor: '#EFE7D4',
    colors: ['#EFE7D4', '#C4A57B', '#6E7F8A', '#4A5459'],
    shape: 'table-lamp',
    price: 1850,
  },
  {
    id: 'area-rug',
    name: 'Area Rug',
    category: 'decor',
    width: 2.4,
    depth: 1.7,
    height: 0.02,
    defaultColor: '#CFC8BA',
    colors: ['#CFC8BA', '#9AA9B0', '#B0A08E', '#8E9E93', '#B88D7A'],
    shape: 'rug',
    isRug: true,
    price: 6800,
  },
  {
    id: 'runner-rug',
    name: 'Runner Rug',
    category: 'decor',
    width: 0.85,
    depth: 2.1,
    height: 0.02,
    defaultColor: '#B8C1C4',
    colors: ['#B8C1C4', '#CFC8BA', '#9AA9B0', '#A4927E', '#8E9E93'],
    shape: 'rug',
    isRug: true,
    price: 3200,
  },
  {
    id: 'potted-plant',
    name: 'Potted Plant',
    category: 'decor',
    width: 0.52,
    depth: 0.52,
    height: 1.15,
    defaultColor: '#567857',
    colors: ['#567857', '#436348', '#6D8C63', '#3E5947'],
    shape: 'plant',
    price: 1200,
  },
  {
    id: 'storage-bench',
    name: 'Entry Bench',
    category: 'decor',
    width: 1.15,
    depth: 0.42,
    height: 0.48,
    defaultColor: '#A98B68',
    colors: ['#A98B68', '#6E7F8A', '#D6D0C4', '#5A4634', '#4F635B'],
    shape: 'bench',
    price: 6900,
  },
] as const;

export const CATALOG_BY_ID = new Map<string, CatalogItem>(
  FURNITURE_CATALOG.map((item) => [item.id, item]),
);

export function getCatalogItem(id: string): CatalogItem | undefined {
  return CATALOG_BY_ID.get(id);
}
