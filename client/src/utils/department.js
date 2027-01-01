const teams = {
  Pothole: 'Road maintenance', 'Damaged Road': 'Road maintenance',
  'Water Leakage': 'Water supply', 'Garbage Accumulation': 'Solid waste management',
  'Overflowing Drain': 'Drainage', 'Broken Streetlight': 'Street lighting',
};

export const suggestedTeam = category => teams[category] || 'General civic services';
