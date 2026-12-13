import { useEffect, useRef, useState } from 'react'

const joints = [
    'Base',
    'Shoulder',
    'Elbow',
    'Wrist 1',
    'Wrist 2',
    'Wrist 3',
]

interface JointSelectorProps {
    selectedJointIndex: number
    onSelectJoint: (index: number) => void
}

export default function JointSelector({
    selectedJointIndex,
    onSelectJoint,
}: JointSelectorProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [focusedIndex, setFocusedIndex] = useState(selectedJointIndex)
    const selectorRef = useRef<HTMLDivElement>(null)
    const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

    useEffect(() => {
        function handleOutsideClick(event: MouseEvent) {
            if (
                selectorRef.current &&
                !selectorRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false)
            }
        }

        document.addEventListener('mousedown', handleOutsideClick)
        return () => document.removeEventListener('mousedown', handleOutsideClick)
    }, [])

    useEffect(() => {
        if (isOpen) {
            optionRefs.current[focusedIndex]?.focus()
        }
    }, [isOpen, focusedIndex])

    function openMenu() {
        setFocusedIndex(selectedJointIndex)
        setIsOpen(true)
    }

    function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
        if (event.key === 'Escape') {
            setIsOpen(false)
            return
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault()
            if (!isOpen) {
                openMenu()
            } else {
                setFocusedIndex((index) => (index + 1) % joints.length)
            }
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault()
            if (!isOpen) {
                openMenu()
            } else {
                setFocusedIndex((index) => (index - 1 + joints.length) % joints.length)
            }
        }

        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (!isOpen) {
                openMenu()
            } else {
                onSelectJoint(focusedIndex)
                setIsOpen(false)
            }
        }
    }

    function selectJoint(index: number) {
        onSelectJoint(index)
        setIsOpen(false)
    }

    return (
        <div className="joint-gauge-selector" ref={selectorRef}>
            <span className="joint-selector-label">Selected joint</span>

            <div className="joint-selector-control">
                <button
                    type="button"
                    className="joint-selector-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={isOpen}
                    aria-controls="joint-selector-listbox"
                    onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
                    onKeyDown={handleKeyDown}
                >
                    <span className="joint-selector-value">
                        <span className="joint-selector-number">
                            {String(selectedJointIndex + 1).padStart(2, '0')}
                        </span>
                        <span>Joint {selectedJointIndex + 1} – {joints[selectedJointIndex]}</span>
                    </span>

                    <span className={`joint-selector-chevron ${isOpen ? 'is-open' : ''}`}>
                        ▾
                    </span>
                </button>

                {isOpen && (
                    <div
                        className="joint-selector-menu"
                        id="joint-selector-listbox"
                        role="listbox"
                        aria-label="Select robot joint"
                    >
                        {joints.map((joint, index) => (
                            <button
                                key={joint}
                                ref={(element) => {
                                    optionRefs.current[index] = element
                                }}
                                type="button"
                                role="option"
                                aria-selected={selectedJointIndex === index}
                                className={`joint-selector-option ${selectedJointIndex === index ? 'is-selected' : ''
                                    }`}
                                onClick={() => selectJoint(index)}
                                onKeyDown={handleKeyDown}
                                tabIndex={focusedIndex === index ? 0 : -1}
                            >
                                <span className="joint-selector-option-number">
                                    {String(index + 1).padStart(2, '0')}
                                </span>
                                <span>Joint {index + 1} – {joint}</span>
                                {selectedJointIndex === index && (
                                    <span className="joint-selector-check">✓</span>
                                )}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}