import React from 'react';
import { Clock } from 'lucide-react';

interface PlaceholderScreenProps {
  title: string;
  description: string;
}

export const PlaceholderScreen: React.FC<PlaceholderScreenProps> = ({ title, description }) => (
  <div className="rounded-2xl bg-white p-4 md:p-8 text-center shadow-sm border border-slate-100">
    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00A87E]">
      <Clock className="h-7 w-7" />
    </div>
    <h2 className="mt-4 text-[22px] md:text-xl font-bold text-slate-900">{title}</h2>
    <p className="mt-2 text-[17px] md:text-base leading-relaxed text-slate-600">{description}</p>
  </div>
);
