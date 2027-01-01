import L from 'leaflet';

const SEVERITY_WEIGHTS = {
  Critical: 1.0,
  High: 0.8,
  Medium: 0.55,
  Low: 0.35,
};

function colorizeHeatPixel(alpha) {
  const t = alpha / 255;
  if (t < 0.35) {
    // Sky blue (#38bdf8)
    return [56, 189, 248, Math.round(alpha * 0.7)];
  }
  if (t < 0.6) {
    // Teal (#2dd4bf)
    return [45, 212, 191, Math.round(alpha * 0.82)];
  }
  if (t < 0.82) {
    // Amber (#fbbf24)
    return [251, 191, 36, Math.round(alpha * 0.9)];
  }
  // Rose / Hot (#f43f5e)
  return [244, 63, 94, Math.min(235, Math.round(alpha * 0.95))];
}

/**
 * Custom lightweight Leaflet Canvas Heatmap Layer weighted by report severity.
 * Works natively with Vite ESM without global window.L dependencies.
 */
export const DensityHeatmapLayer = L.Layer.extend({
  initialize(points = [], options = {}) {
    this._points = points;
    L.setOptions(this, { radius: 34, ...options });
  },

  setPoints(points = []) {
    this._points = points;
    this._redraw();
  },

  onAdd(map) {
    this._map = map;
    const canvas = L.DomUtil.create('canvas', 'leaflet-heatmap-layer');
    canvas.style.position = 'absolute';
    canvas.style.pointerEvents = 'none';
    this._canvas = canvas;

    map.getPanes().overlayPane.appendChild(canvas);
    map.on('moveend zoomend resize', this._redraw, this);
    this._redraw();
  },

  onRemove(map) {
    if (this._canvas && this._canvas.parentNode) {
      this._canvas.parentNode.removeChild(this._canvas);
    }
    map.off('moveend zoomend resize', this._redraw, this);
    this._canvas = null;
    this._map = null;
  },

  _redraw() {
    if (!this._map || !this._canvas) return;

    const size = this._map.getSize();
    const topLeft = this._map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this._canvas, topLeft);

    this._canvas.width = size.x;
    this._canvas.height = size.y;

    const ctx = this._canvas.getContext('2d');
    ctx.clearRect(0, 0, size.x, size.y);

    if (!this._points || this._points.length === 0) return;

    const radius = this.options.radius;

    for (const point of this._points) {
      const containerPt = this._map.latLngToContainerPoint([point.lat, point.lng]);
      if (
        containerPt.x < -radius ||
        containerPt.y < -radius ||
        containerPt.x > size.x + radius ||
        containerPt.y > size.y + radius
      ) {
        continue;
      }

      const weight = SEVERITY_WEIGHTS[point.severity] || 0.55;
      const grad = ctx.createRadialGradient(
        containerPt.x,
        containerPt.y,
        0,
        containerPt.x,
        containerPt.y,
        radius,
      );
      grad.addColorStop(0, `rgba(0, 0, 0, ${Math.min(0.95, 0.55 * weight)})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${0.25 * weight})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(containerPt.x, containerPt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const imgData = ctx.getImageData(0, 0, size.x, size.y);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha === 0) continue;
      const [r, g, b, a] = colorizeHeatPixel(alpha);
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
    ctx.putImageData(imgData, 0, 0);
  },
});
