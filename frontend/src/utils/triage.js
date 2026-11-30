export function getCookie(name) {
  const cookies = document.cookie ? document.cookie.split(';') : [];
  for (let i = 0; i < cookies.length; i += 1) {
    const c = cookies[i].trim();
    if (c.startsWith(`${name}=`)) {
      return decodeURIComponent(c.substring(name.length + 1));
    }
  }
  return '';
}

export function priorityRankValue(p) {
  if (p.priorityLevel === 'Critical' || (p.triageScore || 0) >= 70) return 0;
  if (p.priorityLevel === 'Moderate' || (p.triageScore || 0) >= 40) return 1;
  return 2;
}

export function sortQueue(list) {
  return [...list].sort((a, b) => {
    const tierDiff = priorityRankValue(a) - priorityRankValue(b);
    if (tierDiff !== 0) return tierDiff;
    const timeDiff = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    if (timeDiff !== 0) return timeDiff;
    return (b.triageScore || 0) - (a.triageScore || 0);
  });
}

export function formatWaitTime(createdAt) {
  if (!createdAt) return 'Just arrived';
  const diffMs = Math.max(0, Date.now() - new Date(createdAt).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just arrived';
  if (mins < 60) return `Waiting ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `Waiting ${hrs}h ${rem}m`;
}

export function badgeMeta(patient) {
  const score = patient.triageScore || 0;
  if (patient.priorityLevel === 'Critical' || score >= 70) {
    return { variant: 'p1', label: 'P1 Critical' };
  }
  if (patient.priorityLevel === 'Moderate' || score >= 40) {
    return { variant: 'p2', label: 'P2 Moderate' };
  }
  return { variant: 'p3', label: 'P3 Stable' };
}

export function evaluatePasswordStrength(val) {
  let score = 0;
  if (val.length >= 8) score += 1;
  if (/[a-z]/.test(val) && /[A-Z]/.test(val)) score += 1;
  if (/\d/.test(val)) score += 1;
  if (/[^A-Za-z0-9]/.test(val) || val.length >= 12) score += 1;
  return score;
}
