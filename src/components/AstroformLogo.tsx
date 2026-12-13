import React from 'react';

interface AstroformLogoProps {
  collapsed?: boolean;
}

export const AstroformLogo: React.FC<AstroformLogoProps> = ({ collapsed = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="w-8 h-8 rounded-lg bg-[#B5F5D8] flex items-center justify-center shrink-0 border border-[#101514]/10"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#101514]" fill="none">
          <line x1="12" y1="3" x2="12" y2="21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="5.64" y1="5.64" x2="18.36" y2="18.36" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="18.36" y1="5.64" x2="5.64" y2="18.36" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </div>
      {!collapsed && (
        <span className="font-display font-bold text-lg tracking-tight text-[#101514] dark:text-[#F1F6F4] whitespace-nowrap">
          astroform
        </span>
      )}
    </div>
  );
};
