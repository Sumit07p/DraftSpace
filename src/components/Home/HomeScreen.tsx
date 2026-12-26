import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ROOM_TEMPLATES } from '../../data/templates';
import { getRoomArea } from '../../geometry/room';
import {
  clearAutosavedDesign,
  loadAutosavedDesign,
  parseDesignJson,
} from '../../persistence/designIO';
import { useDesignStore } from '../../store/useDesignStore';
import type { Design, RoomTemplate } from '../../types/design';
import { ArrowRightIcon, FolderOpenIcon, PlanIcon } from '../ui/Icons';
import './HomeScreen.css';

function TemplateBlueprint({ template }: { template: RoomTemplate }) {
  const maxDim = Math.max(template.length, template.width);
  const scale = 60 / maxDim;
  const w = Math.round(template.length * scale);
  const h = Math.round(template.width * scale);
  const x = (120 - w) / 2;
  const y = (76 - h) / 2;

  return (
    <svg
      width="120"
      height="76"
      viewBox="0 0 120 76"
      role="img"
      aria-label={`${template.name} proportion ${template.length} by ${template.width} metres`}
    >
      {/* Subtle cross axes */}
      <line
        x1="60"
        y1="6"
        x2="60"
        y2="70"
        stroke="#CDD5D8"
        strokeWidth="0.75"
        strokeDasharray="2 3"
      />
      <line
        x1="10"
        y1="38"
        x2="110"
        y2="38"
        stroke="#CDD5D8"
        strokeWidth="0.75"
        strokeDasharray="2 3"
      />
      {/* Room floor tint (supports rect, L-shape, and 2-room thumbnails) */}
      {template.id === 'l-shape' ? (
        <polygon
          points={`${x},${y} ${x + w * 0.58},${y} ${x + w * 0.58},${y + h * 0.42} ${x + w},${y + h * 0.42} ${x + w},${y + h} ${x},${y + h}`}
          fill={template.floorColor}
          fillOpacity="0.22"
          stroke="#1C2B33"
          strokeWidth="2"
        />
      ) : template.isMultiRoom ? (
        <>
          <rect
            x={x}
            y={y}
            width={w * 0.56}
            height={h}
            fill={template.floorColor}
            fillOpacity="0.24"
            stroke="#1C2B33"
            strokeWidth="2"
          />
          <rect
            x={x + w * 0.56}
            y={y}
            width={w * 0.44}
            height={h}
            fill="#8F6D4D"
            fillOpacity="0.2"
            stroke="#1C2B33"
            strokeWidth="2"
          />
          <line
            x1={x + w * 0.56}
            y1={y}
            x2={x + w * 0.56}
            y2={y + h}
            stroke="#2457A7"
            strokeWidth="2"
          />
        </>
      ) : (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={template.floorColor}
          fillOpacity="0.22"
          stroke="#1C2B33"
          strokeWidth="2"
        />
      )}
      {/* Thin blueprint dimension line along bottom */}
      <line
        x1={x}
        y1={y + h + 8}
        x2={x + w}
        y2={y + h + 8}
        stroke="#2457A7"
        strokeWidth="0.9"
      />
      <line
        x1={x}
        y1={y + h + 5}
        x2={x}
        y2={y + h + 11}
        stroke="#2457A7"
        strokeWidth="0.9"
      />
      <line
        x1={x + w}
        y1={y + h + 5}
        x2={x + w}
        y2={y + h + 11}
        stroke="#2457A7"
        strokeWidth="0.9"
      />
    </svg>
  );
}

function HeroDraftingSheet() {
  return (
    <div className="hero-drawing-card" aria-hidden="true">
      <svg
        viewBox="0 0 380 230"
        width="100%"
        height="auto"
        style={{ display: 'block' }}
      >
        {/* Outer drawing frame */}
        <rect
          x="8"
          y="8"
          width="364"
          height="214"
          fill="#F5F7F6"
          stroke="#CDD5D8"
          strokeWidth="1"
        />

        {/* Room exterior walls */}
        <rect
          x="82"
          y="42"
          width="216"
          height="146"
          fill="#FFFFFF"
          stroke="#1C2B33"
          strokeWidth="4"
        />

        {/* Subtle floor plank lines */}
        {[66, 90, 114, 138, 162].map((yPos) => (
          <line
            key={yPos}
            x1="84"
            y1={yPos}
            x2="296"
            y2={yPos}
            stroke="#E5E9EB"
            strokeWidth="0.75"
          />
        ))}

        {/* Blueprint architectural window symbol on top wall */}
        <rect x="148" y="39" width="84" height="6" fill="#FFFFFF" stroke="#2457A7" strokeWidth="1.2" />
        <line x1="148" y1="42" x2="232" y2="42" stroke="#2457A7" strokeWidth="0.9" />

        {/* Door opening & swing arc on bottom wall */}
        <line x1="108" y1="188" x2="148" y2="188" stroke="#FFFFFF" strokeWidth="5" />
        <line x1="108" y1="188" x2="108" y2="148" stroke="#1C2B33" strokeWidth="1.5" />
        <path
          d="M 108 148 A 40 40 0 0 1 148 188"
          fill="none"
          stroke="#2457A7"
          strokeWidth="0.9"
          strokeDasharray="3 2"
        />

        {/* Light furniture outline hints */}
        <rect
          x="148"
          y="68"
          width="84"
          height="32"
          rx="2"
          fill="#EAF0F8"
          stroke="#2457A7"
          strokeWidth="1"
        />
        <rect
          x="166"
          y="112"
          width="48"
          height="24"
          rx="2"
          fill="none"
          stroke="#52636C"
          strokeWidth="0.9"
        />

        {/* Horizontal dimension line (top) */}
        <line x1="82" y1="24" x2="298" y2="24" stroke="#2457A7" strokeWidth="1" />
        <line x1="82" y1="18" x2="82" y2="32" stroke="#2457A7" strokeWidth="1" />
        <line x1="298" y1="18" x2="298" y2="32" stroke="#2457A7" strokeWidth="1" />
        <rect x="166" y="16" width="48" height="15" fill="#F5F7F6" />
        <text
          x="190"
          y="27"
          textAnchor="middle"
          fill="#2457A7"
          fontSize="10"
          fontWeight="600"
          fontFamily="Figtree, system-ui, sans-serif"
        >
          5.50 m
        </text>

        {/* Vertical dimension line (right) */}
        <line x1="322" y1="42" x2="322" y2="188" stroke="#2457A7" strokeWidth="1" />
        <line x1="316" y1="42" x2="328" y2="42" stroke="#2457A7" strokeWidth="1" />
        <line x1="316" y1="188" x2="328" y2="188" stroke="#2457A7" strokeWidth="1" />
        <rect x="304" y="106" width="38" height="18" fill="#F5F7F6" />
        <text
          x="323"
          y="119"
          textAnchor="middle"
          fill="#2457A7"
          fontSize="10"
          fontWeight="600"
          fontFamily="Figtree, system-ui, sans-serif"
        >
          4.50 m
        </text>

        {/* Centre datum marker */}
        <circle cx="190" cy="115" r="3" fill="#D99A00" />
        <line x1="182" y1="115" x2="198" y2="115" stroke="#D99A00" strokeWidth="0.9" />
        <line x1="190" y1="107" x2="190" y2="123" stroke="#D99A00" strokeWidth="0.9" />
      </svg>
      <div className="hero-drawing-meta">
        <span>Plan A-01 · Interior Envelope</span>
        <span>Scale 1:50 · Metres</span>
      </div>
    </div>
  );
}

export function HomeScreen() {
  const openTemplate = useDesignStore((state) => state.openTemplate);
  const openDesign = useDesignStore((state) => state.openDesign);
  const statusMessage = useDesignStore((state) => state.statusMessage);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [autosaved, setAutosaved] = useState<Design | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (statusMessage && statusMessage.toLowerCase().includes('share link error')) {
      setErrorMsg(statusMessage);
    }
  }, [statusMessage]);

  useEffect(() => {
    const res = loadAutosavedDesign();
    if (res.design) setAutosaved(res.design);
    if (res.error) setErrorMsg(res.error);
  }, []);

  const handleOpenFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseDesignJson(text);
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }
      setErrorMsg(null);
      const notice =
        result.warnings.length > 0
          ? `Opened "${result.design.name}" (${result.warnings.length} adjustment${result.warnings.length === 1 ? '' : 's'}).`
          : `Opened "${result.design.name}".`;
      openDesign(result.design, notice);
    } catch {
      setErrorMsg('Could not read the selected file.');
    }
  };

  const handleRestore = () => {
    if (!autosaved) return;
    openDesign(autosaved, `Restored "${autosaved.name}".`);
  };

  const handleDiscardAutosave = () => {
    clearAutosavedDesign();
    setAutosaved(null);
  };

  return (
    <div className="home-page drafting-grid-bg">
      <header className="home-header">
        <div className="brand-mark">
          <span className="brand-icon">
            <PlanIcon size={16} />
          </span>
          <span>Draftspace</span>
        </div>
        <span className="home-header-note">
          3D Home Interior Designer · No account required
        </span>
      </header>

      <main className="home-main">
        {autosaved && (
          <div className="restore-banner" role="region" aria-label="Autosaved design">
            <div className="restore-banner-text">
              <strong>Continue last design:</strong> {autosaved.name} (
              {autosaved.room.length.toFixed(1)} × {autosaved.room.width.toFixed(1)} m ·{' '}
              {autosaved.items.length} item{autosaved.items.length === 1 ? '' : 's'})
            </div>
            <div className="restore-banner-actions">
              <button type="button" className="btn-primary-sm" onClick={handleRestore}>
                Restore design
              </button>
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={handleDiscardAutosave}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <section className="home-hero">
          <div>
            <span className="home-eyebrow">Architect&apos;s Drafting Table</span>
            <h1 className="home-title">
              Sketch your room in plan and explore it in 3D.
            </h1>
            <p className="home-description">
              Set exact room dimensions, shape your interior layout, preview it
              from every angle in real-time 3D, and export your design — all
              inside your browser with no login or registration.
            </p>

            <div className="home-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => openTemplate('blank')}
              >
                <span>Start designing</span>
                <ArrowRightIcon size={16} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={handleOpenFile}
                aria-label="Open saved JSON design"
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <FolderOpenIcon size={16} />
                <span>Open a saved design</span>
              </button>
            </div>

            {errorMsg && (
              <div className="home-notice is-error" role="alert">
                {errorMsg}
              </div>
            )}
          </div>

          <HeroDraftingSheet />
        </section>

        <section className="templates-section" aria-labelledby="templates-heading">
          <div className="templates-header">
            <h2 id="templates-heading" className="templates-title">
              Room templates
            </h2>
            <p className="templates-subtitle">
              Choose a starting shell to open directly in the 3D editor.
            </p>
          </div>

          <div className="templates-grid">
            {ROOM_TEMPLATES.map((template) => {
              const area = getRoomArea(template);
              return (
                <button
                  key={template.id}
                  type="button"
                  className="template-card"
                  onClick={() => openTemplate(template.id)}
                >
                  <div className="template-preview">
                    <TemplateBlueprint template={template} />
                  </div>
                  <div className="template-name">{template.name}</div>
                  <div className="template-dims">
                    {template.length.toFixed(1)} × {template.width.toFixed(1)} m ·{' '}
                    {area.toFixed(1)} m²
                  </div>
                  <div className="template-desc">{template.description}</div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <span>All lengths stored in metres; switch to feet anytime in the editor.</span>
        <span>Autosaved locally in your browser · No account required</span>
      </footer>
    </div>
  );
}
