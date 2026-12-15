type NumberStepperProps = {
    value: number;
    min?: number;
    max?: number;
    step?: number;
    onChange: (value: number) => void;
    label: string;
};

export default function NumberStepper({
    value,
    min = 0,
    max,
    step = 1,
    onChange,
    label,
}: NumberStepperProps) {
    const updateValue = (direction: -1 | 1) => {
        const next = Number((value + direction * step).toFixed(4));
        const bounded = max === undefined ? next : Math.min(max, next);

        onChange(Math.max(min, bounded));
    };

    return (
        <div className="number-stepper">
            <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={value}
                aria-label={label}
                onChange={(event) => onChange(Number(event.target.value))}
            />

            <span className="number-stepper__buttons">
                <button
                    type="button"
                    aria-label={`Increase ${label}`}
                    onClick={() => updateValue(1)}
                >
                    <svg viewBox="0 0 12 8" aria-hidden="true">
                        <path d="M1 7 6 1 11 7" />
                    </svg>
                </button>

                <button
                    type="button"
                    aria-label={`Decrease ${label}`}
                    onClick={() => updateValue(-1)}
                >
                    <svg viewBox="0 0 12 8" aria-hidden="true">
                        <path d="m1 1 5 6 5-6" />
                    </svg>
                </button>
            </span>
        </div>
    );
}