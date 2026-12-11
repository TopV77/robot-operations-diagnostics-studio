
import type { ReactNode } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import DiagnosticChart from './DiagnosticChart'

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
        data: { timestampMs: number; temperature: number }[]
    }) => (
        <svg data-testid="composed-chart" data-points={data.length}>
            {children}
        </svg>
    ),

    CartesianGrid: () => <div />,

    XAxis: ({
        dataKey,
        ticks,
    }: {
        dataKey: string
        ticks: number[]
    }) => (
        <div data-testid="x-axis" data-key={dataKey} data-ticks={ticks.length} />
    ),

    YAxis: ({
        domain,
        unit,
    }: {
        domain: [number, number]
        unit: string
    }) => (
        <div data-testid="y-axis" data-domain={domain.join(',')} data-unit={unit} />
    ),

    Area: ({
        dataKey,
        name,
    }: {
        dataKey: string
        name: string
    }) => (
        <div data-testid="area" data-key={dataKey} data-name={name} />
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
        <div data-testid="line" data-key={dataKey} data-name={name} data-color={stroke} />
    ),
}))

const sampleData = [
    { timestampMs: 1000, temperature: 42 },
    { timestampMs: 2000, temperature: 48 },
    { timestampMs: 3000, temperature: 55 },
]

const defaultProps = {
    data: sampleData,
    dataKey: 'temperature',
    name: 'Temperature',
    color: '#ff765e',
    gradientId: 'temperatureFill',
    height: 260,
    yAxisWidth: 60,
    yDomain: [0, 100] as [number, number],
    yTicks: [0, 20, 40, 60, 80, 100],
    unit: ' °C',
    onResize: vi.fn(),
    renderActiveDot: () => null,
}

describe('DiagnosticChart', () => {
    it('passes the supplied telemetry history to the chart', () => {
        render(<DiagnosticChart {...defaultProps} />)

        expect(screen.getByTestId('composed-chart'))
            .toHaveAttribute('data-points', '3')
    })

    it('uses the correct metric for the area and line', () => {
        render(<DiagnosticChart {...defaultProps} />)

        expect(screen.getByTestId('area'))
            .toHaveAttribute('data-key', 'temperature')

        expect(screen.getByTestId('line'))
            .toHaveAttribute('data-key', 'temperature')
    })

    it('handles empty telemetry history', () => {
        render(<DiagnosticChart {...defaultProps} data={[]} />)

        expect(screen.getByTestId('composed-chart'))
            .toHaveAttribute('data-points', '0')
    })

    it('reports chart width through the resize callback', async () => {
        const onResize = vi.fn()

        render(<DiagnosticChart {...defaultProps} onResize={onResize} />)

        screen.getByTestId('resize').click()

        expect(onResize).toHaveBeenCalledWith(800)
    })
})