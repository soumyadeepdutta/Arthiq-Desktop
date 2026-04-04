import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";

export interface CategoryOption {
  id: string;
  name: string;
  icon: string | null;
}

interface CategorySelectProps {
  categories: CategoryOption[];
  value: string | null;
  onChange: (categoryId: string | null) => void;
  disabled?: boolean;
}

function useDropdownPosition(
  isOpen: boolean,
  triggerRef: React.RefObject<HTMLButtonElement | null>
): { top: number; left: number; width: number } | null {
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPosition({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  }, [triggerRef]);

  useEffect(() => {
    if (!isOpen || !triggerRef.current) {
      setPosition(null);
      return;
    }
    updatePosition();
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [isOpen, updatePosition, triggerRef]);

  return position;
}

export function CategorySelect({
  categories,
  value,
  onChange,
  disabled = false,
}: CategorySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownPosition = useDropdownPosition(isOpen, triggerRef);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const inContainer = containerRef.current?.contains(target);
      const inDropdown = dropdownRef.current?.contains(target);
      if (!inContainer && !inDropdown) {
        setIsOpen(false);
        setSearchQuery("");
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  const filteredCategories = categories.filter(
    (cat) =>
      cat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cat.icon ?? "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedCategory = categories.find((cat) => cat.id === value);

  function handleSelect(categoryId: string | null) {
    onChange(categoryId);
    setIsOpen(false);
    setSearchQuery("");
  }

  const dropdownContent = isOpen && !disabled && dropdownPosition && (
    <div
      ref={dropdownRef}
      className="fixed z-[9999] rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d shadow-lg max-h-60 overflow-hidden"
      style={{
        top: dropdownPosition.top,
        left: dropdownPosition.left,
        width: dropdownPosition.width,
        minWidth: 200,
      }}
    >
      <div className="p-2 border-b border-gray-200 dark:border-arthiq-border">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search categories..."
          className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface px-2 py-1.5 text-body text-gray-700 dark:text-arthiq-text focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400"
          autoFocus
        />
      </div>
      <div className="overflow-y-auto max-h-48">
        <button
          type="button"
          onClick={() => handleSelect(null)}
          className={`
            w-full px-3 py-2 text-left text-body transition-motion
            ${value === null
              ? "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300"
              : "text-gray-700 dark:text-arthiq-text hover:bg-gray-100 dark:hover:bg-arthiq-hover"
            }
          `}
        >
          Uncategorized
        </button>
        {filteredCategories.length === 0 ? (
          <div className="px-3 py-2 text-body text-gray-500 dark:text-arthiq-text-muted">
            No categories found
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelect(cat.id)}
              className={`
                w-full px-3 py-2 text-left text-body transition-motion
                ${value === cat.id
                  ? "bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300"
                  : "text-gray-700 dark:text-arthiq-text hover:bg-gray-100 dark:hover:bg-arthiq-hover"
                }
              `}
            >
              {cat.name}
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`
          w-full rounded-lg border px-3 py-1.5 text-left text-body
          transition-motion
          ${disabled
            ? "border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface text-gray-400 dark:text-arthiq-text-muted cursor-not-allowed"
            : isOpen
            ? "border-blue-500 dark:border-blue-400 bg-white dark:bg-arthiq-surface-d"
            : "border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d text-gray-700 dark:text-arthiq-text hover:border-gray-400 dark:hover:border-arthiq-border"
          }
        `}
      >
        <span className="block truncate">
          {selectedCategory ? selectedCategory.name : "Uncategorized"}
        </span>
      </button>

      {dropdownContent && createPortal(dropdownContent, document.body)}
    </div>
  );
}
