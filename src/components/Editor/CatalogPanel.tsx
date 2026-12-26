import { useMemo, useState } from 'react';
import {
  CATALOG_CATEGORIES,
  FURNITURE_CATALOG,
  type FurnitureCategory,
} from '../../data/catalog';
import { formatLength } from '../../geometry/units';
import { useDesignStore } from '../../store/useDesignStore';
import { PlusIcon } from '../ui/Icons';

export const CATALOG_DRAG_MIME = 'application/x-draftspace-catalog';

export function CatalogPanel({ onOpenSuggest }: { onOpenSuggest: () => void }) {
  const unit = useDesignStore((state) => state.design.unit);
  const addItemFromCatalog = useDesignStore((state) => state.addItemFromCatalog);
  const [activeCategory, setActiveCategory] = useState<FurnitureCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FURNITURE_CATALOG.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, query]);

  return (
    <aside className="side-panel side-panel-left" aria-label="Furniture catalog">
      <div className="panel-header">
        <h2 className="panel-title">Catalog</h2>
        <span className="panel-badge">{FURNITURE_CATALOG.length} items</span>
      </div>

      <div className="catalog-controls">
        <button
          type="button"
          className="panel-action-btn is-selected"
          style={{ width: '100%' }}
          onClick={onOpenSuggest}
        >
          Suggest a layout
        </button>

        <label htmlFor="catalog-search-input" className="sr-only">
          Search furniture catalog
        </label>
        <input
          id="catalog-search-input"
          type="search"
          className="catalog-search"
          placeholder="Search furniture..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="category-list" role="tablist" aria-label="Filter by category">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            className={`category-chip${activeCategory === 'all' ? ' is-active' : ''}`}
            onClick={() => setActiveCategory('all')}
          >
            All
          </button>
          {CATALOG_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === category.id}
              className={`category-chip${activeCategory === category.id ? ' is-active' : ''}`}
              onClick={() => setActiveCategory(category.id)}
            >
              {category.label}
            </button>
          ))}
        </div>
      </div>

      <div className="catalog-list">
        {filteredItems.length === 0 ? (
          <div className="panel-empty-box">
            <strong>No matching items</strong>
            Try another search term or pick &ldquo;All&rdquo; categories.
          </div>
        ) : (
          filteredItems.map((item) => (
            <div
              key={item.id}
              className="catalog-item"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(CATALOG_DRAG_MIME, item.id);
                e.dataTransfer.setData('text/plain', item.id);
                e.dataTransfer.effectAllowed = 'copy';
              }}
            >
              <span
                className="catalog-swatch"
                style={{ backgroundColor: item.defaultColor }}
                aria-hidden="true"
              />
              <div className="catalog-item-meta">
                <div className="catalog-item-name">{item.name}</div>
                <div className="catalog-item-dims">
                  {formatLength(item.width, unit, 1)} ×{' '}
                  {formatLength(item.depth, unit, 1)}
                </div>
              </div>
              <button
                type="button"
                className="catalog-add-btn"
                title={`Add ${item.name}`}
                aria-label={`Add ${item.name}`}
                onClick={() => addItemFromCatalog(item.id)}
              >
                <PlusIcon size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="catalog-hint">
        Drag into the room or click <strong>+</strong> to place.
      </div>
    </aside>
  );
}
