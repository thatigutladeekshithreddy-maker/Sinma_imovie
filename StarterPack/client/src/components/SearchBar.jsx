import React from 'react';
import { Search } from 'lucide-react';

const SearchBar = ({
  value,
  onChange,
  placeholder = 'Search...',
  onSearch,
  onKeyDown,
  onFocus,
  className = '',
  inputProps = {},
}) => {
  const handleSubmit = (e) => {
    e.preventDefault();
    if (onSearch) onSearch(value);
  };

  return (
    <form onSubmit={handleSubmit} className={`relative flex items-center ${className}`}>
      <div className="absolute left-3.5 pointer-events-none text-slate-400">
        <Search size={18} />
      </div>
      <input
        type="text"
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        placeholder={placeholder}
        className="w-full bg-[#FFFBF7] dark:bg-slate-800 border border-[#EFE3D6] dark:border-slate-700 focus:border-transparent focus:ring-2 focus:ring-[#5B2FD1] dark:focus:ring-indigo-500 rounded-lg pl-11 pr-4 py-2 text-sm text-[#15132B] dark:text-slate-100 placeholder-[#6E6C85] dark:placeholder-slate-400 focus:outline-none transition-all duration-200"
        {...inputProps}
      />
    </form>
  );
};

export default SearchBar;
