
import { useState } from 'react'

interface MetricOption {
    value: string
    label: string
}

interface MetricSelectorProps {
    value: string
    onChange: (value: string) => void
    options: MetricOption[]
    className?: string
}

export default function MetricSelector({
    value,
    onChange,
    options,
    className = '',
}: MetricSelectorProps) {
    const [isOpen, setIsOpen] = useState(false)

    const selected = options.find((option) => option.value === value)

    return (
        <div className={`metric-selector ${className}`}>
            <button
                type="button"
                className="metric-selector-trigger"
                aria-expanded={isOpen}
                onClick={() => setIsOpen((open) => !open)}
            >
                <span>{selected?.label ?? value}</span>
                <span className={`joint-selector-chevron ${isOpen ? 'is-open' : ''}`}>
                    ⌄
                </span>
            </button>

            {isOpen && (
                <div className="metric-selector-menu">
                    {options.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            className={`metric-selector-option ${option.value === value ? 'is-selected' : ''
                                }`}
                            onClick={() => {
                                onChange(option.value)
                                setIsOpen(false)
                            }}
                        >
                            {option.label}
                            {option.value === value && (
                                <span className="joint-selector-check">✓</span>
                            )}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}