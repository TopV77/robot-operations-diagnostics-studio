import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import IndicatorBubble from './IndicatorBubble'

describe('IndicatorBubble', () => {
    it('renders nothing when chart coordinates are missing', () => {
        const { container } = render(
            <svg>
                <IndicatorBubble
                    chartWidth={800}
                    value={42}
                    unit="°C"
                    bubbleColor="#ff765e"
                    pointColor="#ff765e"
                />
            </svg>,
        )

        expect(container.querySelector('g')).not.toBeInTheDocument()
    })

    it('displays the formatted value and unit', () => {
        render(
            <svg>
                <IndicatorBubble
                    cx={400}
                    cy={200}
                    chartWidth={800}
                    value={42.567}
                    unit="°C"
                    bubbleColor="#ff765e"
                    pointColor="#ff765e"
                />
            </svg>,
        )

        expect(screen.getByText('42.6 °C')).toBeInTheDocument()
    })

    it('respects the configured decimal precision', () => {
        render(
            <svg>
                <IndicatorBubble
                    cx={400}
                    cy={200}
                    chartWidth={800}
                    value={42.567}
                    unit="Nm"
                    bubbleColor="#ff765e"
                    pointColor="#ff765e"
                    decimals={2}
                />
            </svg>,
        )

        expect(screen.getByText('42.57 Nm')).toBeInTheDocument()
    })

    it('keeps the bubble inside the left chart boundary', () => {
        const { container } = render(
            <svg>
                <IndicatorBubble
                    cx={10}
                    cy={200}
                    chartWidth={800}
                    value={42}
                    unit="°C"
                    bubbleColor="#ff765e"
                    pointColor="#ff765e"
                />
            </svg>,
        )

        const path = container.querySelector('path')

        expect(path).toHaveAttribute('d', expect.stringContaining('M 75 150'))
    })

    it('keeps the bubble inside the right chart boundary', () => {
        const { container } = render(
            <svg>
                <IndicatorBubble
                    cx={790}
                    cy={200}
                    chartWidth={800}
                    value={42}
                    unit="°C"
                    bubbleColor="#ff765e"
                    pointColor="#ff765e"
                />
            </svg>,
        )

        const path = container.querySelector('path')

        expect(path).toHaveAttribute('d', expect.stringContaining('Q 795 150 795 160'),
        )
    })

    it('keeps the bubble below the minimum Y boundary', () => {
        const { container } = render(
            <svg>
                <IndicatorBubble
                    cx={400}
                    cy={100}
                    minY={80}
                    chartWidth={800}
                    value={42}
                    unit="°C"
                    bubbleColor="#ff765e"
                    pointColor="#ff765e"
                />
            </svg>,
        )

        const path = container.querySelector('path')

        expect(path).toHaveAttribute('d', expect.stringContaining('M 370 80'))
    })
})