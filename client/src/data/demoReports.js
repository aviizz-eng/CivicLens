// Fictional dashboard records for signed-out visitors and shared report constants.

export const REPORT_STATUSES = [
  'Submitted',
  'Under Review',
  'In Progress',
  'Awaiting Confirmation',
  'Resolved',
  'Rejected',
];

export const ISSUE_CATEGORIES = [
  {
    id: 'pothole',
    label: 'Pothole',
    summary: 'Deep road surface cavities, cracked asphalt, and vehicle hazards.',
  },
  {
    id: 'garbage',
    label: 'Garbage Accumulation',
    summary: 'Uncollected waste piles, overflowing public bins, and illegal dumping.',
  },
  {
    id: 'road-damage',
    label: 'Damaged Road',
    summary: 'Collapsed edges, washed-out pavement, and damaged pedestrian crossings.',
  },
  {
    id: 'drainage',
    label: 'Overflowing Drain',
    summary: 'Blocked storm drains, backed-up gutters, and localized street flooding.',
  },
  {
    id: 'streetlight',
    label: 'Broken Streetlight',
    summary: 'Non-functioning street lamps, exposed wiring, or dark pedestrian corridors.',
  },
  {
    id: 'water-leak',
    label: 'Water Leakage',
    summary: 'Burst municipal supply lines, leaking valves, and continuous road seepage.',
  },
];

export const DEMO_REPORTS = [
  {
    id: 'CL-DEMO-1048',
    title: 'Deep pothole near bus bay entrance',
    category: 'Pothole',
    severity: 'High',
    status: 'In Progress',
    locationLabel: 'Sample Ward 4 — Oakwood Transit Stop',
    createdAt: '2026-11-28T09:15:00Z',
    updatedAt: '2026-11-30T14:20:00Z',
    aiAssisted: true,
    aiConfidence: 0.91,
    description:
      'Large asphalt depression roughly 60 cm wide at the bus bay entry lane, collecting rainwater and forcing two-wheelers to swerve.',
    recommendedAction: 'Dispatch temporary cold-mix patching crew and place reflective cones.',
    statusHistory: [
      { status: 'Submitted', timestamp: '2026-11-28T09:15:00Z', note: 'Submitted by citizen (Demo record)' },
      { status: 'Under Review', timestamp: '2026-11-29T10:05:00Z', note: 'Verified photo & location details' },
      { status: 'In Progress', timestamp: '2026-11-30T14:20:00Z', note: 'Assigned to Ward 4 Road Maintenance' },
    ],
  },
  {
    id: 'CL-DEMO-1047',
    title: 'Overflowing storm drain at market corner',
    category: 'Overflowing Drain',
    severity: 'Critical',
    status: 'Under Review',
    locationLabel: 'Sample Ward 2 — Central Market Lane',
    createdAt: '2026-11-29T07:40:00Z',
    updatedAt: '2026-11-29T16:10:00Z',
    aiAssisted: true,
    aiConfidence: 0.88,
    description:
      'Blocked roadside catch basin causing standing greywater across the pedestrian walkway outside vendor stalls.',
    recommendedAction: 'Schedule vacuum desilting truck and clear inlet grate debris.',
    statusHistory: [
      { status: 'Submitted', timestamp: '2026-11-29T07:40:00Z', note: 'Submitted by citizen (Demo record)' },
      { status: 'Under Review', timestamp: '2026-11-29T16:10:00Z', note: 'Queued for sanitation inspection' },
    ],
  },
  {
    id: 'CL-DEMO-1046',
    title: 'Three consecutive streetlights out along park path',
    category: 'Broken Streetlight',
    severity: 'Medium',
    status: 'Submitted',
    locationLabel: 'Sample Ward 7 — Cedar Park West Perimeter',
    createdAt: '2026-12-01T18:55:00Z',
    updatedAt: '2026-12-01T18:55:00Z',
    aiAssisted: false,
    aiConfidence: null,
    description:
      'Manual report: Poles #14, #15, and #16 remain unlit after dusk, leaving the pedestrian footpath dark.',
    recommendedAction: 'Inspect feeder breaker and replace faulty LED drivers.',
    statusHistory: [
      { status: 'Submitted', timestamp: '2026-12-01T18:55:00Z', note: 'Submitted manually without AI (Demo record)' },
    ],
  },
  {
    id: 'CL-DEMO-1045',
    title: 'Uncollected municipal waste pile behind clinic',
    category: 'Garbage Accumulation',
    severity: 'High',
    status: 'Resolved',
    locationLabel: 'Sample Ward 1 — Maple Street Alley',
    createdAt: '2026-11-22T08:10:00Z',
    updatedAt: '2026-11-25T11:30:00Z',
    aiAssisted: true,
    aiConfidence: 0.94,
    description:
      'Overflowing community bin surrounded by mixed household bags for three consecutive days.',
    recommendedAction: 'Clear spillover waste and restore daily morning pickup schedule.',
    statusHistory: [
      { status: 'Submitted', timestamp: '2026-11-22T08:10:00Z', note: 'Submitted by citizen (Demo record)' },
      { status: 'Under Review', timestamp: '2026-11-22T12:45:00Z', note: 'Confirmed by admin reviewer' },
      { status: 'In Progress', timestamp: '2026-11-23T09:00:00Z', note: 'Sanitation truck dispatched' },
      { status: 'Resolved', timestamp: '2026-11-25T11:30:00Z', note: 'Area cleared and bin replaced' },
    ],
  },
  {
    id: 'CL-DEMO-1044',
    title: 'Continuous clean water seepage from curb valve',
    category: 'Water Leakage',
    severity: 'High',
    status: 'Resolved',
    locationLabel: 'Sample Ward 5 — Riverview Avenue',
    createdAt: '2026-11-19T13:20:00Z',
    updatedAt: '2026-11-21T17:00:00Z',
    aiAssisted: true,
    aiConfidence: 0.85,
    description:
      'Pressurized leak emerging around the inspection hatch near the sidewalk curb, wasting water onto the roadway.',
    recommendedAction: 'Shut isolation valve and replace worn flange gasket.',
    statusHistory: [
      { status: 'Submitted', timestamp: '2026-11-19T13:20:00Z', note: 'Submitted by citizen (Demo record)' },
      { status: 'Under Review', timestamp: '2026-11-19T15:30:00Z', note: 'Marked high priority due to water loss' },
      { status: 'In Progress', timestamp: '2026-11-20T09:30:00Z', note: 'Water utility crew on site' },
      { status: 'Resolved', timestamp: '2026-11-21T17:00:00Z', note: 'Gasket replaced and flow verified stopped' },
    ],
  },
  {
    id: 'CL-DEMO-1043',
    title: 'Cracked pavement apron at school crosswalk',
    category: 'Damaged Road',
    severity: 'Medium',
    status: 'Rejected',
    locationLabel: 'Sample Ward 3 — Hillcrest Elementary Gate',
    createdAt: '2026-11-18T10:00:00Z',
    updatedAt: '2026-11-20T11:15:00Z',
    aiAssisted: true,
    aiConfidence: 0.76,
    description:
      'Uneven concrete slab at the edge of the school driveway apron.',
    recommendedAction: 'Verify whether parcel falls within private school boundary.',
    statusHistory: [
      { status: 'Submitted', timestamp: '2026-11-18T10:00:00Z', note: 'Submitted by citizen (Demo record)' },
      { status: 'Under Review', timestamp: '2026-11-19T09:10:00Z', note: 'Checked parcel jurisdiction' },
      {
        status: 'Rejected',
        timestamp: '2026-11-20T11:15:00Z',
        note: 'Duplicate of existing scheduled resurfacing work order',
      },
    ],
  },
];
