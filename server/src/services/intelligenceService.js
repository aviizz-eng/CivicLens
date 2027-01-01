import { calculateDistanceMeters } from './adminService.js';
import { computeDHashSimilarity } from './imageSimilarityService.js';

const SEVERITY_BASE_SCORE = {
  Critical: 45,
  High: 32,
  Medium: 18,
  Low: 8,
};

export function computePriorityScore(report, allReports = [], now = new Date()) {
  const isClosed = report.status === 'Resolved' || report.status === 'Rejected';
  const baseSeverity = SEVERITY_BASE_SCORE[report.severity] || 18;

  let ageBoost = 0;
  if (!isClosed && report.created_at) {
    const daysOpen = Math.max(
      0,
      (now.getTime() - new Date(report.created_at).getTime()) / (1000 * 60 * 60 * 24),
    );
    ageBoost = Math.min(25, Math.round(daysOpen * 2.5));
  }

  let nearbyActiveCount = 0;
  if (
    !isClosed &&
    typeof report.latitude === 'number' &&
    typeof report.longitude === 'number'
  ) {
    for (const other of allReports) {
      if (other.id === report.id) continue;
      if (other.status === 'Resolved' || other.status === 'Rejected') continue;
      if (other.category !== report.category) continue;
      if (typeof other.latitude !== 'number' || typeof other.longitude !== 'number') continue;

      const dist = calculateDistanceMeters(
        report.latitude,
        report.longitude,
        other.latitude,
        other.longitude,
      );
      if (dist <= 250) {
        nearbyActiveCount += 1;
      }
    }
  }
  const clusterBoost = Math.min(20, nearbyActiveCount * 7);

  const rawScore = isClosed
    ? 0
    : Math.min(100, baseSeverity + ageBoost + clusterBoost);

  let tier = 'Low';
  if (isClosed) {
    tier = 'Closed';
  } else if (rawScore >= 70) {
    tier = 'Urgent';
  } else if (rawScore >= 45) {
    tier = 'High';
  } else if (rawScore >= 25) {
    tier = 'Normal';
  }

  return {
    priorityScore: rawScore,
    priorityTier: tier,
    priorityFactors: {
      baseSeverity,
      ageBoost,
      clusterBoost,
      nearbyActiveCount,
    },
  };
}

export function detectSmartDuplicates(
  reports,
  { maxDistanceMeters = 200, minImageSimilarity = 0.72 } = {},
) {
  const active = reports.filter(
    (r) =>
      typeof r.latitude === 'number' &&
      typeof r.longitude === 'number' &&
      r.status !== 'Resolved' &&
      r.status !== 'Rejected',
  );

  const candidates = [];
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      const distanceMeters = calculateDistanceMeters(
        a.latitude,
        a.longitude,
        b.latitude,
        b.longitude,
      );
      if (distanceMeters > maxDistanceMeters) continue;

      const sameCategory = a.category === b.category;
      const imageSimilarity = computeDHashSimilarity(a.image_dhash, b.image_dhash);

      const qualifiesByLocationAndCategory = sameCategory && distanceMeters <= 150;
      const qualifiesByVisualMatch =
        imageSimilarity !== null && imageSimilarity >= minImageSimilarity;

      if (!qualifiesByLocationAndCategory && !qualifiesByVisualMatch) {
        continue;
      }

      const locationScore = Math.max(0, 1 - distanceMeters / maxDistanceMeters);
      const combinedScore =
        imageSimilarity !== null
          ? Math.round(
              (locationScore * 0.45 + (sameCategory ? 0.25 : 0) + imageSimilarity * 0.3) * 100,
            )
          : Math.round((locationScore * 0.6 + (sameCategory ? 0.4 : 0)) * 100);

      const isOlderFirst = new Date(a.created_at) <= new Date(b.created_at);
      candidates.push({
        combinedScore,
        distanceMeters,
        sameCategory,
        imageSimilarity,
        category: sameCategory ? a.category : `${a.category} / ${b.category}`,
        olderReport: isOlderFirst ? a : b,
        newerReport: isOlderFirst ? b : a,
      });
    }
  }

  return candidates.sort((c1, c2) => c2.combinedScore - c1.combinedScore);
}

export function detectRepeatedHotspots(
  reports,
  { radiusMeters = 250, minReports = 2 } = {},
) {
  // A hotspot is a connected component of same-category reports. Traverse
  // every neighbor, including chains, in stable order for reproducible centers.
  const mappable = reports.filter(
    (r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude),
  ).sort((a, b) => a.id.localeCompare(b.id));
  const visited = new Set();
  const hotspots = [];

  for (const seed of mappable) {
    if (visited.has(seed.id)) continue;
    const cluster = [seed];
    visited.add(seed.id);
    for (let i = 0; i < cluster.length; i += 1) {
      const point = cluster[i];
      for (const candidate of mappable) {
        if (visited.has(candidate.id) || candidate.category !== seed.category) continue;
        const dist = calculateDistanceMeters(
          point.latitude, point.longitude, candidate.latitude, candidate.longitude,
        );
        if (dist <= radiusMeters) {
          cluster.push(candidate);
          visited.add(candidate.id);
        }
      }
    }

    if (cluster.length >= minReports) {
      const activeCount = cluster.filter(
        (r) => r.status !== 'Resolved' && r.status !== 'Rejected',
      ).length;
      const resolvedCount = cluster.filter((r) => r.status === 'Resolved').length;
      const centerLat = Number(
        (cluster.reduce((sum, r) => sum + r.latitude, 0) / cluster.length).toFixed(6),
      );
      const centerLng = Number(
        (cluster.reduce((sum, r) => sum + r.longitude, 0) / cluster.length).toFixed(6),
      );

      hotspots.push({
        inspectionDate: estimateInspection(cluster),
        id: `${seed.category}-${centerLat}-${centerLng}`,
        category: seed.category,
        totalCount: cluster.length,
        activeCount,
        resolvedCount,
        centerLat,
        centerLng,
        sampleLocationLabel: seed.location_label || 'Area cluster',
        reportReferences: cluster.map((r) => r.reference_code || r.id),
      });
    }
  }

  return hotspots.sort((a, b) => b.totalCount - a.totalCount);
}

export function extractNeighborhoodName(locationLabel) {
  if (!locationLabel || !locationLabel.trim()) {
    return 'Unspecified Area';
  }
  const cleaned = locationLabel.trim();
  if (cleaned.includes('—')) {
    return cleaned.split('—')[0].trim() || cleaned;
  }
  if (cleaned.includes(' - ')) {
    return cleaned.split(' - ')[0].trim() || cleaned;
  }
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
    return parts[parts.length - 1] || cleaned;
  }
  return cleaned;
}

export function computeResolutionHours(report) {
  if (report.status !== 'Resolved' || !report.created_at) {
    return null;
  }

  let resolvedAtIso = report.updated_at;
  if (Array.isArray(report.status_history) && report.status_history.length > 0) {
    const resolvedEntries = report.status_history
      .filter((entry) => entry.status === 'Resolved' && entry.created_at)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (resolvedEntries[0]) {
      resolvedAtIso = resolvedEntries[0].created_at;
    }
  }

  if (!resolvedAtIso) return null;
  const diffMs = new Date(resolvedAtIso).getTime() - new Date(report.created_at).getTime();
  if (Number.isNaN(diffMs)) return null;
  return Number((Math.max(0, diffMs) / (1000 * 60 * 60)).toFixed(1));
}

export function computeResolutionAnalytics(reports) {
  const durations = [];
  const byCategoryMap = {};

  for (const report of reports) {
    const hours = computeResolutionHours(report);
    if (hours === null) continue;
    durations.push(hours);
    if (!byCategoryMap[report.category]) {
      byCategoryMap[report.category] = [];
    }
    byCategoryMap[report.category].push(hours);
  }

  if (durations.length === 0) {
    return {
      resolvedCount: 0,
      averageResolutionHours: null,
      medianResolutionHours: null,
      fastestResolutionHours: null,
      slowestResolutionHours: null,
      byCategory: [],
    };
  }

  const sorted = [...durations].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0
      ? Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1))
      : sorted[mid];

  const sum = durations.reduce((acc, h) => acc + h, 0);
  const byCategory = Object.entries(byCategoryMap)
    .map(([category, list]) => ({
      category,
      resolvedCount: list.length,
      averageHours: Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(1)),
    }))
    .sort((a, b) => b.resolvedCount - a.resolvedCount);

  return {
    resolvedCount: durations.length,
    averageResolutionHours: Number((sum / durations.length).toFixed(1)),
    medianResolutionHours: median,
    fastestResolutionHours: sorted[0],
    slowestResolutionHours: sorted[sorted.length - 1],
    byCategory,
  };
}

export function computeNeighborhoodAnalytics(reports) {
  const groups = new Map();

  for (const report of reports) {
    const neighborhood = extractNeighborhoodName(report.location_label);
    if (!groups.has(neighborhood)) {
      groups.set(neighborhood, {
        neighborhood,
        total: 0,
        active: 0,
        resolved: 0,
        highOrCritical: 0,
        resolutionHoursList: [],
        categoryCounts: {},
      });
    }

    const entry = groups.get(neighborhood);
    entry.total += 1;
    if (report.status === 'Resolved') {
      entry.resolved += 1;
      const hours = computeResolutionHours(report);
      if (hours !== null) entry.resolutionHoursList.push(hours);
    } else if (report.status !== 'Rejected') {
      entry.active += 1;
    }

    if (report.severity === 'High' || report.severity === 'Critical') {
      entry.highOrCritical += 1;
    }

    entry.categoryCounts[report.category] = (entry.categoryCounts[report.category] || 0) + 1;
  }

  return Array.from(groups.values())
    .map((entry) => {
      const topCategoryEntry = Object.entries(entry.categoryCounts).sort(
        (a, b) => b[1] - a[1],
      )[0];
      const avgResolutionHours =
        entry.resolutionHoursList.length > 0
          ? Number(
              (
                entry.resolutionHoursList.reduce((a, b) => a + b, 0) /
                entry.resolutionHoursList.length
              ).toFixed(1),
            )
          : null;

      return {
        neighborhood: entry.neighborhood,
        total: entry.total,
        active: entry.active,
        resolved: entry.resolved,
        highOrCritical: entry.highOrCritical,
        avgResolutionHours,
        topCategory: topCategoryEntry ? topCategoryEntry[0] : 'N/A',
      };
    })
    .sort((a, b) => b.total - a.total);
}

// Require four distinct incident dates spanning at least a month.
export function estimateInspection(cluster) {
  const day = 86400000;
  const days = [...new Set(cluster.filter(r => r.status !== 'Rejected' && !r.duplicate_of_id)
    .map(r => Math.floor(Date.parse(r.created_at) / day)).filter(Number.isFinite))].sort((a,b) => a-b);
  if (days.length < 4 || days.at(-1) - days[0] < 30) return null;
  const gaps = days.slice(1).map((d,i) => d - days[i]).sort((a,b) => a-b);
  const middle = Math.floor(gaps.length / 2);
  const median = (gaps[middle] + gaps[gaps.length - middle - 1]) / 2;
  return new Date((days.at(-1) + Math.round(median)) * day).toISOString();
}
