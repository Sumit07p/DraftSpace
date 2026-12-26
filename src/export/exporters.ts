import { jsPDF } from 'jspdf';
import { Group, Mesh, type Object3D } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { getCatalogItem } from '../data/catalog';
import { computeDesignBudget, formatINRForPdf } from '../geometry/budget';
import { getItemCorners } from '../geometry/furniture';
import { getRoomArea } from '../geometry/room';
import { formatArea, formatLength } from '../geometry/units';
import { slugifyFilename } from '../persistence/designIO';
import type { Design } from '../types/design';
import { getSceneExportHandle } from './sceneBridge';

export interface ExportResult {
  ok: boolean;
  error?: string;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Computes a fitted transform placing a room (metres, centred at 0,0) inside
 * a target PDF rectangle with padding for blueprint dimension lines.
 */
export function computePdfPlanTransform(
  roomLength: number,
  roomWidth: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  margin = 18,
): { scale: number; cx: number; cy: number } {
  const availW = Math.max(10, boxW - margin * 2);
  const availH = Math.max(10, boxH - margin * 2);
  const scale = Math.min(availW / Math.max(0.5, roomLength), availH / Math.max(0.5, roomWidth));
  return {
    scale,
    cx: boxX + boxW / 2,
    cy: boxY + boxH / 2,
  };
}

/**
 * Builds a clean clone containing only real Mesh geometry (excluding selection
 * lines, dimension helpers, and HTML overlays) for GLB and OBJ export.
 */
export function buildCleanMeshClone(source: Object3D): Group {
  const root = new Group();
  root.name = 'DraftspaceScene';

  // Ensure world transforms are up-to-date before cloning each mesh
  source.updateWorldMatrix(true, true);

  source.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    if (!obj.visible) return;
    // Skip thin section-cut ink caps and selection helper lines
    if (obj.name.startsWith('helper-')) return;

    const meshClone = obj.clone(false);
    // Bake exact world transform into mesh clone so hierarchy flattening is lossless
    obj.matrixWorld.decompose(
      meshClone.position,
      meshClone.quaternion,
      meshClone.scale,
    );
    meshClone.updateMatrix();
    root.add(meshClone);
  });

  return root;
}

export function exportImageSnapshot(
  format: 'png' | 'jpg',
  design: Design,
): ExportResult {
  const handle = getSceneExportHandle();
  if (!handle) {
    return {
      ok: false,
      error: 'Switch to 3D Orbit or Walk view first to export an image snapshot.',
    };
  }

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const bg = design.lighting === 'evening' ? '#1E2630' : '#EDF1F0';
  const dataUrl = handle.captureSnapshot(mime, bg);
  if (!dataUrl) {
    return { ok: false, error: 'Could not capture the 3D canvas image.' };
  }

  downloadDataUrl(dataUrl, `${slugifyFilename(design.name)}.${format}`);
  return { ok: true };
}

/**
 * Exports either the full room assembly or a single selected furniture item
 * as a binary GLB Blob at true-to-life 1:1 metre scale (used by AR preview).
 */
export async function exportGlbBlob(
  targetItemId?: string | null,
): Promise<{ ok: true; blob: Blob; scaleNote: string } | { ok: false; error: string }> {
  const handle = getSceneExportHandle();
  if (!handle) {
    return {
      ok: false,
      error: 'Switch to 3D Orbit or Walk view before opening AR preview.',
    };
  }

  const roomGroup = handle.getRoomGroup();
  if (!roomGroup) {
    return { ok: false, error: '3D scene is not ready yet.' };
  }

  const targetObject = targetItemId
    ? roomGroup.getObjectByName(`furniture-${targetItemId}`) ?? roomGroup
    : roomGroup;

  const exportGroup = buildCleanMeshClone(targetObject);
  const exporter = new GLTFExporter();

  return new Promise((resolve) => {
    exporter.parse(
      exportGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve({
            ok: true,
            blob: new Blob([result], { type: 'model/gltf-binary' }),
            scaleNote: '1:1 true-to-life scale (1 unit = 1 metre)',
          });
        } else {
          resolve({ ok: false, error: 'Expected binary GLB output.' });
        }
      },
      (err) => {
        console.error('AR GLB export error:', err);
        resolve({ ok: false, error: 'Could not generate GLB for AR preview.' });
      },
      { binary: true },
    );
  });
}

export async function exportGlb(design: Design): Promise<ExportResult> {
  const handle = getSceneExportHandle();
  if (!handle) {
    return {
      ok: false,
      error: 'Switch to 3D Orbit or Walk view first to export GLB.',
    };
  }

  const roomGroup = handle.getRoomGroup();
  if (!roomGroup) {
    return { ok: false, error: '3D room geometry is not ready yet.' };
  }

  const exportGroup = buildCleanMeshClone(roomGroup);
  const exporter = new GLTFExporter();

  return new Promise<ExportResult>((resolve) => {
    exporter.parse(
      exportGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          downloadBlob(blob, `${slugifyFilename(design.name)}.glb`);
          resolve({ ok: true });
        } else {
          const blob = new Blob([JSON.stringify(result, null, 2)], {
            type: 'application/json',
          });
          downloadBlob(blob, `${slugifyFilename(design.name)}.gltf`);
          resolve({ ok: true });
        }
      },
      (err) => {
        console.error('GLB export error:', err);
        resolve({ ok: false, error: 'GLB export failed. Try again in 3D view.' });
      },
      { binary: true },
    );
  });
}

export function exportObj(design: Design): ExportResult {
  const handle = getSceneExportHandle();
  if (!handle) {
    return {
      ok: false,
      error: 'Switch to 3D Orbit or Walk view first to export OBJ.',
    };
  }

  const roomGroup = handle.getRoomGroup();
  if (!roomGroup) {
    return { ok: false, error: '3D room geometry is not ready yet.' };
  }

  try {
    const exportGroup = buildCleanMeshClone(roomGroup);
    const exporter = new OBJExporter();
    const objText = exporter.parse(exportGroup);
    const blob = new Blob([objText], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, `${slugifyFilename(design.name)}.obj`);
    return { ok: true };
  } catch (err) {
    console.error('OBJ export error:', err);
    return { ok: false, error: 'OBJ export failed. Try again in 3D view.' };
  }
}

function drawPdfArc(
  doc: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  startRad: number,
  endRad: number,
  segments = 14,
): void {
  const step = (endRad - startRad) / segments;
  for (let i = 0; i < segments; i++) {
    const a0 = startRad + i * step;
    const a1 = a0 + step;
    doc.line(
      cx + Math.cos(a0) * radius,
      cy + Math.sin(a0) * radius,
      cx + Math.cos(a1) * radius,
      cy + Math.sin(a1) * radius,
    );
  }
}

function drawPdfFloorPlan(
  doc: jsPDF,
  design: Design,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
): void {
  const { room, items, unit } = design;

  // Frame
  doc.setDrawColor('#CDD5D8');
  doc.setFillColor('#F5F7F6');
  doc.setLineWidth(0.35);
  doc.rect(boxX, boxY, boxW, boxH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor('#52636C');
  doc.text('2D FLOOR PLAN (TOP VIEW)', boxX + 4, boxY + 6);

  const { scale, cx, cy } = computePdfPlanTransform(
    room.length + room.wallThickness * 2,
    room.width + room.wallThickness * 2,
    boxX,
    boxY + 4,
    boxW,
    boxH - 8,
    18,
  );

  const rL = room.length * scale;
  const rW = room.width * scale;
  const wt = room.wallThickness * scale;
  const left = cx - rL / 2;
  const top = cy - rW / 2;

  // Interior floor fill
  doc.setFillColor('#FFFFFF');
  doc.rect(left, top, rL, rW, 'F');

  // Furniture outlines inside floor (using exact rotated corners so PDF matches 2D & 3D)
  items.forEach((item) => {
    const ix = cx + item.x * scale;
    const iy = cy + item.z * scale;
    const iw = item.width * scale;
    const id = item.depth * scale;
    const cat = getCatalogItem(item.catalogId);
    const isRug = Boolean(cat?.isRug) || item.height <= 0.05;

    doc.setDrawColor(isRug ? '#9BA8AE' : '#1C2B33');
    doc.setFillColor(item.color);
    doc.setLineWidth(isRug ? 0.18 : 0.28);

    if (
      cat?.shape === 'round-table' ||
      cat?.shape === 'lamp' ||
      cat?.shape === 'table-lamp' ||
      cat?.shape === 'plant'
    ) {
      doc.ellipse(ix, iy, iw / 2, id / 2, 'D');
    } else {
      const corners = getItemCorners(item).map((p) => ({
        x: cx + p.x * scale,
        y: cy + p.z * scale,
      }));
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        doc.line(a.x, a.y, b.x, b.y);
      }
    }

    if (!isRug && Math.max(iw, id) > 10 && Math.min(iw, id) > 6) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor('#1C2B33');
      const shortName = item.name.length > 12 ? `${item.name.slice(0, 10)}…` : item.name;
      doc.text(shortName, ix, iy + 1.2, { align: 'center' });
    }
  });

  // Solid architectural walls
  doc.setFillColor('#1C2B33');
  doc.rect(left - wt, top - wt, rL + wt * 2, wt, 'F'); // north
  doc.rect(left - wt, top + rW, rL + wt * 2, wt, 'F'); // south
  doc.rect(left - wt, top, wt, rW, 'F'); // west
  doc.rect(left + rL, top, wt, rW, 'F'); // east

  // Openings (doors & windows)
  room.openings.forEach((op) => {
    const oW = op.width * scale;
    const off = op.offset * scale;
    doc.setFillColor('#FFFFFF');
    doc.setDrawColor(op.type === 'window' ? '#2457A7' : '#1C2B33');
    doc.setLineWidth(0.35);

    if (op.wall === 'north') {
      doc.rect(left + off, top - wt - 0.1, oW, wt + 0.2, 'F');
      if (op.type === 'window') {
        doc.line(left + off, top - wt / 2, left + off + oW, top - wt / 2);
      } else {
        doc.line(left + off, top, left + off, top + oW);
        doc.setDrawColor('#2457A7');
        doc.setLineWidth(0.18);
        drawPdfArc(doc, left + off, top, oW, 0, Math.PI / 2);
      }
    } else if (op.wall === 'south') {
      doc.rect(left + off, top + rW - 0.1, oW, wt + 0.2, 'F');
      if (op.type === 'window') {
        doc.line(left + off, top + rW + wt / 2, left + off + oW, top + rW + wt / 2);
      } else {
        doc.line(left + off + oW, top + rW, left + off + oW, top + rW - oW);
        doc.setDrawColor('#2457A7');
        doc.setLineWidth(0.18);
        drawPdfArc(doc, left + off + oW, top + rW, oW, Math.PI, Math.PI * 1.5);
      }
    } else if (op.wall === 'west') {
      doc.rect(left - wt - 0.1, top + off, wt + 0.2, oW, 'F');
      if (op.type === 'window') {
        doc.line(left - wt / 2, top + off, left - wt / 2, top + off + oW);
      } else {
        doc.line(left, top + off + oW, left + oW, top + off + oW);
        doc.setDrawColor('#2457A7');
        doc.setLineWidth(0.18);
        drawPdfArc(doc, left, top + off + oW, oW, -Math.PI / 2, 0);
      }
    } else if (op.wall === 'east') {
      doc.rect(left + rL - 0.1, top + off, wt + 0.2, oW, 'F');
      if (op.type === 'window') {
        doc.line(left + rL + wt / 2, top + off, left + rL + wt / 2, top + off + oW);
      } else {
        doc.line(left + rL, top + off, left + rL - oW, top + off);
        doc.setDrawColor('#2457A7');
        doc.setLineWidth(0.18);
        drawPdfArc(doc, left + rL, top + off, oW, Math.PI / 2, Math.PI);
      }
    }
  });

  // Blueprint dimension lines
  doc.setDrawColor('#2457A7');
  doc.setTextColor('#2457A7');
  doc.setLineWidth(0.3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);

  // Length (bottom)
  const dimY = top + rW + wt + 7;
  doc.line(left, dimY, left + rL, dimY);
  doc.line(left, dimY - 1.5, left, dimY + 1.5);
  doc.line(left + rL, dimY - 1.5, left + rL, dimY + 1.5);
  doc.text(formatLength(room.length, unit), cx, dimY + 4, { align: 'center' });

  // Width (right)
  const dimX = left + rL + wt + 6;
  doc.line(dimX, top, dimX, top + rW);
  doc.line(dimX - 1.5, top, dimX + 1.5, top);
  doc.line(dimX - 1.5, top + rW, dimX + 1.5, top + rW);
  doc.text(formatLength(room.width, unit), dimX + 2.5, cy + 1);
}

export function exportPdfReport(design: Design): ExportResult {
  try {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = 297;
    const pageH = 210;
    const margin = 12;

    // Header band
    doc.setFillColor('#2457A7');
    doc.rect(0, 0, pageW, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor('#FFFFFF');
    doc.text(design.name || 'Untitled Room', margin, 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const areaText = formatArea(getRoomArea(design.room), design.unit);
    const dimsText = `${formatLength(design.room.length, design.unit)} × ${formatLength(design.room.width, design.unit)} × ${formatLength(design.room.height, design.unit)}`;
    doc.text(
      `Draftspace Interior Plan  ·  ${dimsText}  ·  ${areaText}  ·  ${new Date().toLocaleDateString()}`,
      pageW - margin,
      11.5,
      { align: 'right' },
    );

    // Left column: crisp vector 2D Floor Plan
    const leftW = 148;
    const topY = 26;
    const panelH = 112;
    drawPdfFloorPlan(doc, design, margin, topY, leftW, panelH);

    // Right column: 3D snapshot (if mounted)
    const rightX = margin + leftW + 8;
    const rightW = pageW - rightX - margin;
    doc.setDrawColor('#CDD5D8');
    doc.setFillColor('#F5F7F6');
    doc.setLineWidth(0.35);
    doc.rect(rightX, topY, rightW, panelH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor('#52636C');
    doc.text('3D VIEW SNAPSHOT', rightX + 4, topY + 6);

    const handle = getSceneExportHandle();
    const bg = design.lighting === 'evening' ? '#1E2630' : '#EDF1F0';
    const snapshot = handle ? handle.captureSnapshot('image/jpeg', bg) : null;
    if (snapshot) {
      doc.addImage(snapshot, 'JPEG', rightX + 3, topY + 9, rightW - 6, panelH - 12);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor('#6B7C85');
      doc.text(
        'Open 3D Orbit or Walk view before exporting PDF',
        rightX + rightW / 2,
        topY + panelH / 2 - 2,
        { align: 'center' },
      );
      doc.text(
        'to include a rendered 3D snapshot here.',
        rightX + rightW / 2,
        topY + panelH / 2 + 4,
        { align: 'center' },
      );
    }

    // Bottom section: Item list & openings summary
    let tableY = topY + panelH + 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor('#1C2B33');
    doc.text(
      `Furniture & Openings Schedule (${design.items.length} items, ${design.room.openings.length} openings)`,
      margin,
      tableY,
    );
    tableY += 5;

    doc.setFillColor('#EDF1F0');
    doc.rect(margin, tableY, pageW - margin * 2, 7, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor('#52636C');
    doc.text('ITEM', margin + 3, tableY + 4.8);
    doc.text('CATEGORY', margin + 78, tableY + 4.8);
    doc.text('WIDTH × DEPTH × HEIGHT', margin + 124, tableY + 4.8);
    doc.text('COLOUR / WALL', margin + 206, tableY + 4.8);
    doc.text('EST. PRICE', margin + 244, tableY + 4.8);
    tableY += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor('#1C2B33');

    const budget = computeDesignBudget(design);
    const priceByCatalog = new Map(
      budget.furnitureLines.map((line) => [line.catalogId, line.unitPrice]),
    );

    const rows: {
      name: string;
      category: string;
      size: string;
      color: string;
      price: string;
    }[] = [
      ...design.room.openings.map((op) => ({
        name: op.type === 'door' ? 'Door' : 'Window',
        category: 'Opening',
        size: `${formatLength(op.width, design.unit)} × ${formatLength(op.height, design.unit)}`,
        color: op.wall,
        price: '-',
      })),
      ...design.items.map((item) => {
        const cat = getCatalogItem(item.catalogId);
        const unitPrice = priceByCatalog.get(item.catalogId) ?? cat?.price ?? 0;
        return {
          name: item.name,
          category: cat ? cat.category : 'furniture',
          size: `${formatLength(item.width, design.unit)} × ${formatLength(item.depth, design.unit)} × ${formatLength(item.height, design.unit)}`,
          color: item.color,
          price: formatINRForPdf(unitPrice),
        };
      }),
    ];

    if (rows.length === 0) {
      doc.setTextColor('#6B7C85');
      doc.text('No furniture items or openings added yet.', margin + 3, tableY + 6);
      tableY += 8;
    } else {
      for (const row of rows) {
        if (tableY > pageH - 22) {
          doc.addPage();
          tableY = 18;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor('#52636C');
          doc.text('ITEM', margin + 3, tableY);
          doc.text('CATEGORY', margin + 78, tableY);
          doc.text('SIZE', margin + 124, tableY);
          doc.text('COLOUR / WALL', margin + 206, tableY);
          doc.text('EST. PRICE', margin + 244, tableY);
          tableY += 5;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor('#1C2B33');
        }
        doc.setDrawColor('#E4E8EA');
        doc.line(margin, tableY + 5.8, pageW - margin, tableY + 5.8);
        doc.text(row.name.slice(0, 32), margin + 3, tableY + 4);
        doc.text(row.category, margin + 78, tableY + 4);
        doc.text(row.size, margin + 124, tableY + 4);
        doc.text(row.color, margin + 206, tableY + 4);
        doc.text(row.price, margin + 244, tableY + 4);
        tableY += 6;
      }
    }

    // Estimated Budget Summary box
    if (tableY > pageH - 24) {
      doc.addPage();
      tableY = 18;
    } else {
      tableY += 5;
    }
    doc.setFillColor('#EAF0F8');
    doc.setDrawColor('#2457A7');
    doc.setLineWidth(0.35);
    doc.rect(margin, tableY, pageW - margin * 2, 13, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor('#1C2B33');
    doc.text(
      `Flooring (${budget.floorArea.toFixed(1)} m2): ${formatINRForPdf(budget.floorCost)}   ·   Walls (${budget.wallArea.toFixed(1)} m2): ${formatINRForPdf(budget.wallCost)}   ·   Furniture: ${formatINRForPdf(budget.furnitureTotal)}`,
      margin + 4,
      tableY + 8,
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor('#2457A7');
    doc.text(
      `Estimated Total: ${formatINRForPdf(budget.grandTotal)}`,
      pageW - margin - 4,
      tableY + 8.2,
      { align: 'right' },
    );

    doc.save(`${slugifyFilename(design.name)}.pdf`);
    return { ok: true };
  } catch (err) {
    console.error('PDF export error:', err);
    return { ok: false, error: 'PDF export failed.' };
  }
}
