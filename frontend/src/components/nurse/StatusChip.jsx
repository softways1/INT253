import React from 'react';
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckCircleIcon,
  ClockIcon,
  SparklesIcon,
} from './NurseIcons';

const STATUS_STYLES = {
  awaiting: {
    pill: 'bg-zinc-100 text-zinc-700 border-zinc-200/80',
    Icon: ClockIcon,
  },
  progress: {
    pill: 'bg-[#F2EEFE] text-[#5B21B6] border-[#DDD6FE]',
    Icon: SparklesIcon,
  },
  normal: {
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: CheckCircleIcon,
  },
  low: {
    pill: 'bg-sky-50 text-sky-800 border-sky-200',
    Icon: ArrowDownIcon,
  },
  high: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: ArrowUpIcon,
  },
  critical: {
    pill: 'bg-red-50 text-red-800 border-red-200',
    Icon: AlertTriangleIcon,
  },
};

export function StatusChip({ status = 'awaiting', label, size = 'sm', className = '' }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.awaiting;
  const { Icon } = cfg;
  const pad = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap transition-colors duration-200 ${pad} ${cfg.pill} ${className}`.trim()}
    >
      <Icon size={size === 'xs' ? 12 : 13} className="shrink-0" />
      <span>{label}</span>
    </span>
  );
}
