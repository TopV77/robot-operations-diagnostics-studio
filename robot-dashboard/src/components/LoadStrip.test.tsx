import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import LoadStrip from './LoadStrip'

describe('LoadStrip', () => {
    it('displays the Load label and accessible description', () => {
        render(<LoadStrip chartData={[]} />)

        expect(screen.getByText('Load')).toBeInTheDocument()
        expect(screen.getByLabelText('Load mode over time')).toBeInTheDocument()
    })

    it('renders one segment for each chart entry', () => {
        const chartData = [
            { timestamp: '2026-12-12T10:00:00Z', loadMode: 'NORMAL' },
            { timestamp: '2026-12-12T10:01:00Z', loadMode: 'HEAVY' },
            { timestamp: '2026-12-12T10:02:00Z', loadMode: 'NORMAL' },
        ]

        const { container } = render(<LoadStrip chartData={chartData} />)

        expect(
            container.querySelectorAll('.load-strip-segment'),
        ).toHaveLength(3)
    })

    it('assigns the correct CSS class to each load mode', () => {
        const chartData = [
            { timestamp: '2026-12-12T10:00:00Z', loadMode: 'NORMAL' },
            { timestamp: '2026-12-12T10:01:00Z', loadMode: 'HEAVY' },
        ]

        const { container } = render(<LoadStrip chartData={chartData} />)

        expect(container.querySelector('.load-normal')).toBeInTheDocument()
        expect(container.querySelector('.load-heavy')).toBeInTheDocument()
    })

    it('displays the load mode and timestamp in the tooltip', () => {
        const chartData = [
            { timestamp: '2026-12-12T10:00:00Z', loadMode: 'HEAVY' },
        ]

        const { container } = render(<LoadStrip chartData={chartData} />)

        const segment = container.querySelector('.load-strip-segment')

        expect(segment).toHaveAttribute(
            'title',
            `HEAVY · ${new Date(chartData[0].timestamp).toLocaleTimeString()}`,
        )
    })

    it('renders no segments when chart data is empty', () => {
        const { container } = render(<LoadStrip chartData={[]} />)

        expect(
            container.querySelectorAll('.load-strip-segment'),
        ).toHaveLength(0)
    })
})