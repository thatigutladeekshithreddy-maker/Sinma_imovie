import React from 'react';

const Input = ({
  label,
  type = 'text',
  name,
  value,
  onChange,
  placeholder,
  error,
  required = false,
  className = '',
  ...props
}) => {
  return (
    <div className={`w-full ${className}`}>
      {label && (
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className={`w-full bg-[#FFFBF7] dark:bg-slate-800 border ${
          error
            ? 'border-red-500 focus:ring-red-500'
            : 'border-[#EFE3D6] dark:border-slate-700 focus:ring-[#5B2FD1] dark:focus:ring-indigo-500'
        } text-[#15132B] dark:text-slate-100 placeholder-[#6E6C85] dark:placeholder-slate-400 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:border-transparent transition-all duration-200`}
        {...props}
      />
      {error && <span className="text-xs text-red-500 mt-1 block">{error}</span>}
    </div>
  );
};

export default Input;
