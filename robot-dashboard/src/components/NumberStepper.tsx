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
            <span className="number-stepper__mobile-controls">
                <button
                    type="button"
                    aria-label={`Decrease ${label}`}
                    disabled={value <= min}
                    onClick={() => updateValue(-1)}
                >
                    −
                </button>
            </span>

            <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={value}
                aria-label={label}
                onChange={(event) => onChange(Number(event.target.value))}
            />

            <span className="number-stepper__mobile-controls">
                <button
                    type="button"
                    aria-label={`Increase ${label}`}
                    disabled={max !== undefined && value >= max}
                    onClick={() => updateValue(1)}
                >
                    +
                </button>
            </span>

            <span className="number-stepper__buttons">
                {/* Keep your existing desktop arrow buttons here */}
            </span>
        </div>
    );
}