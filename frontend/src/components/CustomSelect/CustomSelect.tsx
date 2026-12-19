import React, { useEffect, useRef, useState } from 'react';
import './CustomSelect.scss';

export interface CustomSelectOption<T extends string | number = string> {
    value: T;
    label: string;
    shortLabel?: string;
    description?: string;
    icon?: string;
}

interface CustomSelectProps<T extends string | number = string> {
    value: T;
    options: CustomSelectOption<T>[];
    onChange: (value: T) => void;
    menuTitle?: string;
    title?: string;
    placement?: 'bottom-left' | 'bottom-right' | 'top-right';
    compact?: boolean;
    className?: string;
}

function CustomSelect<T extends string | number = string>({
    value,
    options,
    onChange,
    menuTitle,
    title,
    placement = 'bottom-left',
    compact = false,
    className = '',
}: CustomSelectProps<T>) {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find((opt) => opt.value === value) || options[0];

    useEffect(() => {
        if (!isOpen) return;

        const handleOutsideClick = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    return (
        <div
            ref={wrapperRef}
            className={`bchatCustomSelect ${isOpen ? 'isOpen' : ''} ${compact ? 'isCompact' : ''} ${className}`}
        >
            <button
                type="button"
                className="bchatSelectTrigger"
                onClick={() => setIsOpen((prev) => !prev)}
                title={title}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
            >
                {selectedOption?.icon && (
                    <i className={`${selectedOption.icon} triggerLeadingIcon`} aria-hidden="true" />
                )}
                <span className="triggerLabel">
                    {selectedOption?.shortLabel || selectedOption?.label}
                </span>
                <i className="fa-solid fa-chevron-down triggerChevron" aria-hidden="true" />
            </button>

            {isOpen && (
                <div className={`bchatSelectMenu placement-${placement}`} role="listbox">
                    {menuTitle && <div className="bchatSelectMenuTitle">{menuTitle}</div>}
                    <div className="bchatSelectOptionsList">
                        {options.map((opt) => {
                            const isSelected = opt.value === value;
                            return (
                                <button
                                    key={String(opt.value)}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    className={`bchatSelectOption ${isSelected ? 'isSelected' : ''}`}
                                    onClick={() => {
                                        onChange(opt.value);
                                        setIsOpen(false);
                                    }}
                                >
                                    {opt.icon && (
                                        <span className="optionIconWrap" aria-hidden="true">
                                            <i className={opt.icon} />
                                        </span>
                                    )}
                                    <span className="optionTextGroup">
                                        <span className="optionLabel">{opt.label}</span>
                                        {opt.description && (
                                            <span className="optionDescription">{opt.description}</span>
                                        )}
                                    </span>
                                    {isSelected && (
                                        <i className="fa-solid fa-check optionCheckIcon" aria-hidden="true" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

export default CustomSelect;
