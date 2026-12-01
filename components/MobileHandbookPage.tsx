import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { playClick } from '../utils/audio';

export const MobileHandbookPage = ({ title, subtitle, children }: React.PropsWithChildren<{ title: string; subtitle: string }>) => {
    const navigate = useNavigate();
    return (
        <div className="mobile-page mobile-handbook-page w-full min-h-[100dvh] bg-[#F2F4F8] flex flex-col font-sans relative">
            <div className="mobile-handbook-header bg-[#003375] px-5 pt-[calc(env(safe-area-inset-top)+10px)] pb-2.5 text-white shrink-0 sticky top-0 z-40 shadow-[0_8px_20px_rgba(0,51,117,0.18)]">
                <div className="grid grid-cols-[42px_1fr_42px] items-center gap-3">
                    <button onClick={() => { playClick(); navigate(-1); }} className="ui-action flex h-[42px] w-[42px] items-center justify-center rounded-[14px] bg-white text-[#0D1B3E] shadow-[0_2px_10px_rgba(13,27,62,0.08)] transition-colors active:scale-95">
                        <ChevronLeft size={22} strokeWidth={2.5} />
                    </button>
                    <div className="min-w-0 text-center">
                        <h1 className="ui-page-title truncate text-[20px] font-black leading-tight tracking-normal text-white">{title}</h1>
                        <p className="ui-secondary mt-0.5 truncate text-[12px] font-semibold text-white">{subtitle}</p>
                    </div>
                    <div className="w-[42px]"></div>
                </div>
            </div>

            <div className="mobile-handbook-content w-full flex-1 overflow-y-auto px-4 sm:px-5 pb-[calc(104px+env(safe-area-inset-bottom))] pt-2 custom-scrollbar">
                {children}
            </div>
        </div>
    );
};
