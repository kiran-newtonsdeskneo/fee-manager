import React from 'react';

export const HomeSkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="h-24 rounded-2xl bg-white p-4 shadow-sm border border-slate-100">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="mt-3 h-8 w-16 rounded bg-slate-200" />
      </div>
      <div className="h-24 rounded-2xl bg-white p-4 shadow-sm border border-slate-100">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="mt-3 h-8 w-24 rounded bg-slate-200" />
      </div>
      <div className="h-24 rounded-2xl bg-white p-4 shadow-sm border border-slate-100">
        <div className="h-4 w-28 rounded bg-slate-200" />
        <div className="mt-3 h-6 w-20 rounded bg-slate-200" />
      </div>
    </div>
    <div className="space-y-3 pt-2">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-20 rounded-2xl bg-white p-4 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-5 w-32 rounded bg-slate-200" />
              <div className="h-4 w-24 rounded bg-slate-100" />
            </div>
            <div className="h-6 w-20 rounded bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const ListSkeleton: React.FC = () => (
  <div className="space-y-3 animate-pulse">
    {[1, 2, 3, 4].map((i) => (
      <div key={i} className="h-20 rounded-2xl bg-white p-4 shadow-sm border border-slate-100">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-5 w-36 rounded bg-slate-200" />
            <div className="h-4 w-48 rounded bg-slate-100" />
          </div>
          <div className="h-6 w-20 rounded bg-slate-200" />
        </div>
      </div>
    ))}
  </div>
);
