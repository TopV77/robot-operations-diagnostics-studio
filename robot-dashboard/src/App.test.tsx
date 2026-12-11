
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'

vi.mock('./ros', () => ({
    robotEnableService: { callService: vi.fn() },
    servoEnableService: { callService: vi.fn() },
}))

vi.mock('./components/GaugeCard', () => ({
    default: () => <div />,
}))

vi.mock('./components/DiagnosticChart', () => ({
    default: () => <div />,
}))

vi.mock('./components/JointDiagnosticChart', () => ({
    default: () => <div />,
}))

vi.mock('./components/IndicatorBubble', () => ({
    default: () => <div />,
}))

vi.mock('./components/LoadStrip', () => ({
    default: () => <div />,
}))

vi.mock('./components/JointTelemetryTile', () => ({
    default: () => <div />,
}))


class MockWebSocket {
    static CONNECTING = 0
    static OPEN = 1
    static instances: MockWebSocket[] = []

    readyState = MockWebSocket.CONNECTING

    onopen: ((event: Event) => void) | null = null
    onmessage: ((event: MessageEvent) => void) | null = null
    onerror: ((event: Event) => void) | null = null
    onclose: ((event: CloseEvent) => void) | null = null

    constructor() {
        MockWebSocket.instances.push(this)
    }

    receive(data: unknown) {
        this.onmessage?.({
            data: JSON.stringify(data),
        } as MessageEvent)
    }

    close() {
        this.readyState = 3
    }
}

afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

describe('Robot dashboard', () => {
    it('shows WAITING before receiving telemetry', () => {
        vi.stubGlobal('WebSocket', MockWebSocket)

        render(<App />)

        fireEvent.click(
            screen.getByRole('button', { name: 'Telemetry' })
        )

        const telemetryStatus = document.querySelector(
            '.telemetry-page-status strong'
        )

        expect(telemetryStatus).toHaveTextContent('WAITING')
        expect(
            screen.getByText('Waiting for telemetry from ROS')
        ).toBeInTheDocument()
    })

    it('displays live telemetry received from the backend', () => {
        vi.stubGlobal('WebSocket', MockWebSocket)
        MockWebSocket.instances = []

        render(<App />)

        fireEvent.click(
            screen.getByRole('button', { name: 'Telemetry' })
        )

        const socket = MockWebSocket.instances[0]

        expect(socket).toBeDefined()

        act(() => {
            socket.receive({
                type: 'telemetry',
                data: {
                    temperature: 52.0,
                    robot_power_w: 450,
                    vibration: 0.22,
                    state: 'RUNNING',
                    servo_state: 'ON',
                    load_mode: 'NORMAL',
                    receivedAt: new Date().toISOString(),
                    joints: [],
                },
            })
        })

        expect(
            document.querySelector('.telemetry-page-status strong')
        ).toHaveTextContent('LIVE')

        expect(screen.getByText('52.0')).toBeInTheDocument()
        expect(screen.getByText('450')).toBeInTheDocument()
        expect(screen.getByText('0.220')).toBeInTheDocument()
        expect(screen.getByText('RUNNING')).toBeInTheDocument()
    })


    it('marks telemetry as STALE after five seconds without updates', () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date('2026-12-12T10:00:00Z'))
        vi.stubGlobal('WebSocket', MockWebSocket)
        MockWebSocket.instances = []

        render(<App />)

        fireEvent.click(
            screen.getByRole('button', { name: 'Telemetry' })
        )

        const socket = MockWebSocket.instances[0]

        act(() => {
            socket.receive({
                type: 'telemetry',
                data: {
                    temperature: 52.0,
                    robot_power_w: 450,
                    vibration: 0.22,
                    state: 'RUNNING',
                    servo_state: 'ON',
                    load_mode: 'NORMAL',
                    receivedAt: new Date().toISOString(),
                    joints: [],
                },
            })
        })

        expect(
            document.querySelector('.telemetry-page-status strong')
        ).toHaveTextContent('LIVE')

        act(() => {
            vi.advanceTimersByTime(5100)
        })

        expect(
            document.querySelector('.telemetry-page-status strong')
        ).toHaveTextContent('STALE')
    })


    it('displays diagnostic warnings and active faults', () => {
        vi.stubGlobal('WebSocket', MockWebSocket)
        MockWebSocket.instances = []

        render(<App />)

        const socket = MockWebSocket.instances[0]

        act(() => {
            socket.receive({
                type: 'diagnostics',
                data: {
                    status: 'WARNING',
                    faults: ['TEMP_HIGH'],
                    temperature: 75.0,
                    robot_power_w: 450,
                    vibration: 0.22,
                    receivedAt: new Date().toISOString(),
                },
            })
        })

        expect(screen.getAllByText('WARNING').length).toBeGreaterThan(0)
        expect(screen.getByText('TEMP_HIGH')).toBeInTheDocument()
        expect(screen.getByText('Active faults: 1')).toBeInTheDocument()
    })


    it('displays critical diagnostic status and faults', () => {
        vi.stubGlobal('WebSocket', MockWebSocket)
        MockWebSocket.instances = []

        render(<App />)

        const socket = MockWebSocket.instances[0]

        act(() => {
            socket.receive({
                type: 'diagnostics',
                data: {
                    status: 'CRITICAL',
                    faults: ['TEMP_HIGH', 'VIBRATION_HIGH'],
                    temperature: 90.0,
                    robot_power_w: 560,
                    vibration: 2.9,
                    receivedAt: new Date().toISOString(),
                },
            })
        })

        expect(screen.getAllByText('CRITICAL').length).toBeGreaterThan(0)
        expect(screen.getByText('TEMP_HIGH')).toBeInTheDocument()
        expect(screen.getByText('VIBRATION_HIGH')).toBeInTheDocument()
        expect(screen.getByText('Active faults: 2')).toBeInTheDocument()
    })
})