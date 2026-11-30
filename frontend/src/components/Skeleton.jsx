import React from 'react';

export function QueueSkeletonList() {
  return (
    <div className="space-y-3">
      <div className="surface-card p-5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="skeleton w-10 h-10 rounded-xl" />
          <div className="space-y-2">
            <div className="skeleton h-4 w-40" />
            <div className="skeleton h-3 w-24" />
          </div>
        </div>
        <div className="skeleton h-6 w-24 rounded-full" />
      </div>
      <div className="surface-card p-5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="skeleton w-10 h-10 rounded-xl" />
          <div className="space-y-2">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-3 w-24" />
          </div>
        </div>
        <div className="skeleton h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}

export function DoctorSkeletonList() {
  return (
    <div className="space-y-4">
      <div className="surface-card p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton h-6 w-28 rounded-full" />
        </div>
        <div className="skeleton h-4 w-72" />
        <div className="skeleton h-9 w-36 rounded-full" />
      </div>
      <div className="surface-card p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="skeleton h-5 w-44" />
          <div className="skeleton h-6 w-28 rounded-full" />
        </div>
        <div className="skeleton h-4 w-64" />
      </div>
    </div>
  );
}
