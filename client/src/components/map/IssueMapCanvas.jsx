import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DensityHeatmapLayer } from './DensityHeatmapLayer';

const DEFAULT_CENTER = [20.5937, 78.9629];
const DEFAULT_ZOOM = 4;

const STATUS_PIN_COLORS = {
  Submitted: '#38bdf8',
  'Awaiting Confirmation': '#a78bfa',
  'Under Review': '#fbbf24',
  'In Progress': '#2dd4bf',
  Resolved: '#34d399',
  Rejected: '#fb7185',
};

function createStatusPinIcon(status, isSelected = false) {
  const color = STATUS_PIN_COLORS[status] || '#94a3b8';
  const size = isSelected ? 30 : 22;
  const ring = isSelected ? '0 0 0 4px rgba(45,212,191,0.35)' : '0 4px 12px rgba(0,0,0,0.45)';

  return L.divIcon({
    className: 'civiclens-issue-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:3px solid #080d1a;box-shadow:${ring};"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function IssueMapCanvas({
  reports,
  selectedReportId,
  onSelectReport,
  displayMode = 'pins', // 'pins' | 'heatmap' | 'both'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const heatLayerRef = useRef(null);
  const onSelectRef = useRef(onSelectReport);

  useEffect(() => {
    onSelectRef.current = onSelectReport;
  }, [onSelectReport]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    const heatLayer = new DensityHeatmapLayer([], { radius: 36 });

    mapRef.current = map;
    layerGroupRef.current = layerGroup;
    heatLayerRef.current = heatLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      heatLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    const heatLayer = heatLayerRef.current;
    if (!map || !layerGroup || !heatLayer) return;

    layerGroup.clearLayers();

    const mappable = reports.filter(
      (r) => typeof r.latitude === 'number' && typeof r.longitude === 'number',
    );

    const showPins = displayMode === 'pins' || displayMode === 'both';
    const showHeatmap = displayMode === 'heatmap' || displayMode === 'both';

    if (showHeatmap && mappable.length > 0) {
      if (!map.hasLayer(heatLayer)) {
        heatLayer.addTo(map);
      }
      heatLayer.setPoints(
        mappable.map((r) => ({
          lat: r.latitude,
          lng: r.longitude,
          severity: r.severity,
        })),
      );
    } else if (map.hasLayer(heatLayer)) {
      map.removeLayer(heatLayer);
    }

    if (mappable.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      return;
    }

    const bounds = [];
    for (const report of mappable) {
      bounds.push([report.latitude, report.longitude]);
      if (!showPins) continue;

      const isSelected = report.id === selectedReportId;
      const marker = L.marker([report.latitude, report.longitude], {
        icon: createStatusPinIcon(report.status, isSelected),
      });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '190px';
      popupEl.innerHTML = `
        <div style="font-family:Inter,system-ui,sans-serif;color:#0f172a;">
          <div style="font-size:11px;font-weight:700;color:#0d9488;">${escapeHtml(report.id)}</div>
          <div style="font-size:13px;font-weight:700;margin-top:2px;">${escapeHtml(report.title)}</div>
          <div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(report.category)} • ${escapeHtml(report.status)}</div>
          <button type="button" data-open-detail style="margin-top:8px;width:100%;padding:6px 10px;border-radius:6px;background:#0f172a;color:#f8fafc;font-size:11px;font-weight:600;border:none;cursor:pointer;">
            View Full Details
          </button>
        </div>
      `;

      const detailBtn = popupEl.querySelector('[data-open-detail]');
      if (detailBtn) {
        detailBtn.addEventListener('click', () => {
          onSelectRef.current(report);
        });
      }

      marker.bindPopup(popupEl);
      marker.addTo(layerGroup);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 15, { animate: true });
    } else {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }, [reports, selectedReportId, displayMode]);

  return (
    <div
      ref={containerRef}
      aria-label="Community civic issues OpenStreetMap view"
      className="h-[460px] w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
    />
  );
}
