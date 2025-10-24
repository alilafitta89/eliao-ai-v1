
import React from 'react';

interface PanelProps {
    children: React.ReactNode;
    className?: string;
}

const Panel: React.FC<PanelProps> = ({ children, className = '' }) => {
    return (
        <div
            className={`bg-white/50 dark:bg-white/10 backdrop-blur-xl border border-d6b773/40 rounded-3xl p-6 shadow-[0_0_25px_rgba(214,183,115,0.25)] dark:shadow-[0_0_25px_rgba(214,183,115,0.1)] transition-all duration-300 ${className}`}
        >
            {children}
        </div>
    );
};

export default Panel;
