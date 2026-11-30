import React from 'react';

export function PriorityBadge({ variant = 'purple', className = '', children }) {
  return (
    <span className={`priority-badge priority-badge--${variant} ${className}`.trim()}>
      {variant !== 'purple' && <span className="priority-dot" />}
      {children}
    </span>
  );
}
