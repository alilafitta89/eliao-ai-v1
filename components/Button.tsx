
import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    children: React.ReactNode;
}

const Button: React.FC<ButtonProps> = ({ children, className = '', ...props }) => {
    return (
        <button
            {...props}
            className={`w-full bg-gradient-to-br from-[#1f4b5a] via-[#2b6272] to-[#d6b773] text-white font-semibold py-3 px-5 rounded-2xl text-shadow-button shadow-[0_0_15px_rgba(214,183,115,0.4)] transition-all duration-300 ease-in-out hover:scale-[1.03] hover:shadow-[0_0_30px_rgba(242,213,140,0.6)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#f2d58c] disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
        >
            {children}
        </button>
    );
};

export default Button;
