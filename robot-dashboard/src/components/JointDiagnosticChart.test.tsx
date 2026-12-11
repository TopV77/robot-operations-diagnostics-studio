import type { ReactNode } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import JointDiagnosticChart from './JointDiagnosticChart'

vi.mock('recharts', () => ({
    ResponsiveContainer: ({
        children,
        onResize,
    }: {
        children?: ReactNode
        onResize?: (width: number) => void
    }) => (
        <div data-testid="responsive-container">
            <button
                data-testid="resize"
                onClick={() => onResize?.(800)}
            />
            {children}
        </div>
    ),

    ComposedChart: ({
        children,
        data,
    }: {
        children?: ReactNode
        data: { timestampMs: number; value: number }[]
    }) => (
        <svg data-testid="composed-chart" data-points={data.length}>
            {children}
        </svg>
    ),

    CartesianGrid: () => <g />,
    XAxis: () => <g data-testid="x-axis" />,
    YAxis: () => <g data-testid="y-axis" />,

    Area: ({
        dataKey,
        name,
    }: {
        dataKey: string
        name: string
    }) => (
        <g data-testid="area" data-key={dataKey} data-name={name} />
    ),

    Line: ({
        dataKey,
        name,
        stroke,
    }: {
        dataKey: string
        name: string
        stroke: string
    }) => (
        <g data-testid="line" data-key={dataKey} data-name={name} data-color={stroke} />
    ),
}))

vi.mock('./IndicatorBubble', () => ({
    default: () => null,
}))

const defaultProps = {
    jointName: 'Joint 1',
    metric: {
        label: 'Temperature',
        max: 100,
        ticks: [0, 20, 40, 60, 80, 100],
        decimals: 1,
        unit: '°C',
        color: '#ff765e',
    },
    series: [],
    chartTicks: [1000, 2000, 3000, 4000, 5000],
    chartWidth: 800,
    onResize: vi.fn(),
}

describe('JointDiagnosticChart', () => {
    it('displays a waiting message when there is no joint telemetry', () => {
        render(<JointDiagnosticChart {...defaultProps} />)

        expect(screen.getByText('Waiting for joint telemetry…')).toBeInTheDocument()
        expect(screen.queryByTestId('composed-chart')).not.toBeInTheDocument()
    })

    it('displays the load strip even when there is no telemetry', () => {
        render(
            <JointDiagnosticChart
                {...defaultProps}
                loadStrip={<div>Load distribution</div>}
            />,
        )

        expect(screen.getByText('Load distribution')).toBeInTheDocument()
    })

    it('renders the chart when joint telemetry is available', () => {
        const series = [
            { timestampMs: 1000, value: 42 },
            { timestampMs: 2000, value: 48 },
            { timestampMs: 3000, value: 55 },
        ]

        render(
            <JointDiagnosticChart
                {...defaultProps}
                series={series}
            />,
        )

        expect(screen.getByTestId('composed-chart'))
            .toHaveAttribute('data-points', '3')

        expect(screen.queryByText('Waiting for joint telemetry…'))
            .not.toBeInTheDocument()
    })

    it('displays controls in compact mode', () => {
        render(
            <JointDiagnosticChart
                {...defaultProps}
                compact
                controls={<button>Metric selector</button>}
            />,
        )

        expect(screen.getByText('Metric selector')).toBeInTheDocument()
    })

    it('does not display controls outside compact mode', () => {
        render(
            <JointDiagnosticChart
                {...defaultProps}
                controls={<button>Metric selector</button>}
            />,
        )

        expect(screen.queryByText('Metric selector')).not.toBeInTheDocument()
    })

    it('reports chart width through the resize callback', () => {
        const onResize = vi.fn()

        render(
            <JointDiagnosticChart
                {...defaultProps}
                series={[{ timestampMs: 1000, value: 42 }]}
                onResize={onResize}
            />,
        )

        screen.getByTestId('resize').click()

        expect(onResize).toHaveBeenCalledWith(800)
    })
})