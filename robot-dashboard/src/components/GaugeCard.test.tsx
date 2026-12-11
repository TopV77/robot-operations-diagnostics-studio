
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import GaugeCard from './GaugeCard'

const defaultProps = {
    title: 'Temperature',
    description: 'Motor temperature',
    value: 50,
    unit: '°C',
    max: 100,
    decimals: 1,
    warningAt: 70,
    criticalAt: 85,
}

describe('GaugeCard', () => {
    it('displays normal status below the warning threshold', () => {
        const { container } = render(
            <GaugeCard {...defaultProps} value={60} />
        )

        expect(screen.getByText('NORMAL')).toBeInTheDocument()
        expect(container.querySelector('.metric-gauge-card--normal'))
            .toBeInTheDocument()
    })

    it('displays warning at the warning threshold', () => {
        const { container } = render(
            <GaugeCard {...defaultProps} value={70} />
        )

        expect(screen.getByText('WARNING')).toBeInTheDocument()
        expect(container.querySelector('.metric-gauge-card--warning'))
            .toBeInTheDocument()
    })

    it('displays critical at the critical threshold', () => {
        const { container } = render(
            <GaugeCard {...defaultProps} value={85} />
        )

        expect(screen.getByText('CRITICAL')).toBeInTheDocument()
        expect(container.querySelector('.metric-gauge-card--critical'))
            .toBeInTheDocument()
    })

    it('displays the correct value and unit', () => {
        render(<GaugeCard {...defaultProps} value={52.35} />)

        expect(screen.getByText('52.4')).toBeInTheDocument()
        expect(screen.getByText('°C')).toBeInTheDocument()
    })

    it('clamps gauge progress to its maximum scale', () => {
        const { container } = render(
            <GaugeCard {...defaultProps} value={120} />
        )

        const progress = container.querySelector(
            '.metric-gauge-progress'
        )

        expect(progress).toHaveStyle({
            strokeDasharray: '100 100',
        })
    })
})