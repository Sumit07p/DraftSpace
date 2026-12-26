import { useMemo } from 'react';
import { computeDesignBudget, formatINR } from '../../geometry/budget';
import { useDesignStore } from '../../store/useDesignStore';

export function BudgetModal({ onClose }: { onClose: () => void }) {
  const design = useDesignStore((state) => state.design);
  const setBudgetRates = useDesignStore((state) => state.setBudgetRates);
  const setCatalogItemPrice = useDesignStore((state) => state.setCatalogItemPrice);

  const budget = useMemo(() => computeDesignBudget(design), [design]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card modal-card-wide"
        style={{ maxWidth: '640px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="budget-modal-title" className="modal-title">
              Estimated budget (INR)
            </h2>
            <p className="modal-subtitle">
              Approximate estimate only — adjust rates per m² and item prices to match your local quotes.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close budget estimate"
          >
            ×
          </button>
        </div>

        <div className="suggest-body">
          {/* Surface finish rates */}
          <div className="budget-rates-grid">
            <div className="dim-field">
              <label htmlFor="budget-wall-rate" className="dim-label">
                Wall paint &amp; finish (₹ / m²)
              </label>
              <div className="dim-input-wrap">
                <input
                  id="budget-wall-rate"
                  type="number"
                  min={0}
                  step={25}
                  className="dim-input"
                  value={budget.wallRatePerSqm}
                  onChange={(e) =>
                    setBudgetRates({ wallRatePerSqm: Number(e.target.value) })
                  }
                />
                <span className="dim-unit">₹/m²</span>
              </div>
              <span className="dim-value-hint">
                {budget.wallArea.toFixed(1)} m² net wall = <strong>{formatINR(budget.wallCost)}</strong>
              </span>
            </div>

            <div className="dim-field">
              <label htmlFor="budget-floor-rate" className="dim-label">
                Flooring material (₹ / m²)
              </label>
              <div className="dim-input-wrap">
                <input
                  id="budget-floor-rate"
                  type="number"
                  min={0}
                  step={50}
                  className="dim-input"
                  value={budget.floorRatePerSqm}
                  onChange={(e) =>
                    setBudgetRates({ floorRatePerSqm: Number(e.target.value) })
                  }
                />
                <span className="dim-unit">₹/m²</span>
              </div>
              <span className="dim-value-hint">
                {budget.floorArea.toFixed(1)} m² floor = <strong>{formatINR(budget.floorCost)}</strong>
              </span>
            </div>
          </div>

          {/* Placed furniture item list */}
          <div>
            <p className="section-label" style={{ marginBottom: '8px' }}>
              Furniture &amp; decor ({design.items.length} placed)
            </p>
            {budget.furnitureLines.length === 0 ? (
              <p className="muted-note">
                Add furniture from the catalog or click &ldquo;Suggest a layout&rdquo; to include items in your estimate.
              </p>
            ) : (
              <div className="budget-table">
                {budget.furnitureLines.map((line) => (
                  <div key={line.catalogId} className="budget-row">
                    <div className="budget-row-name">
                      <span>{line.name}</span>
                      <span className="budget-qty">× {line.quantity}</span>
                    </div>
                    <div className="dim-input-wrap" style={{ width: '130px' }}>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        aria-label={`Unit price for ${line.name}`}
                        className="dim-input"
                        value={line.unitPrice}
                        onChange={(e) =>
                          setCatalogItemPrice(line.catalogId, Number(e.target.value))
                        }
                      />
                      <span className="dim-unit">₹</span>
                    </div>
                    <div className="budget-subtotal">{formatINR(line.subtotal)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Total summary */}
          <div className="budget-total-bar">
            <div className="budget-breakdown-mini">
              <span>Walls {formatINR(budget.wallCost)}</span>
              <span>·</span>
              <span>Floor {formatINR(budget.floorCost)}</span>
              <span>·</span>
              <span>Furniture {formatINR(budget.furnitureTotal)}</span>
            </div>
            <div className="budget-grand-total">
              <span className="budget-est-tag">Estimated total</span>
              <strong>{formatINR(budget.grandTotal)}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
