
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import JointTelemetryTile from './JointTelemetryTile'
import type { JointTelemetry } from '../types/telemetry'

const normalJoint: JointTelemetry = {
    name: 'Joint 1',
    state: 'RUNNING',
    health_state: 'NORMAL',
    health_metric: null,
    load: 45,
    temperature: 42.5,
    current: 3.2,
    torque: 12.5,
    vibration: 0.15,
}

describe('JointTelemetryTile', () => {
    it('displays the joint name, normal status and measurements', () => {
        render(<JointTelemetryTile joint={normalJoint} />)

        expect(screen.getByText('Joint 1')).toBeInTheDocument()
        expect(screen.getByText('NORMAL')).toBeInTheDocument()
        expect(screen.getByText('42.50')).toBeInTheDocument()
        expect(screen.getByText('3.20')).toBeInTheDocument()
        expect(screen.getByText('12.50')).toBeInTheDocument()
        expect(screen.getByText('0.15')).toBeInTheDocument()
    })

    it('highlights the metric responsible for a warning', () => {
        const warningJoint: JointTelemetry = {
            ...normalJoint,
            health_state: 'WARNING',
            health_metric: 'temperature',
        }

        const { container } = render(
            <JointTelemetryTile joint={warningJoint} />
        )

        expect(screen.getByText('WARNING')).toBeInTheDocument()

        const temperatureMetric = container.querySelector(
            '.telemetry-joint-metric.is-warning'
        )

        expect(temperatureMetric).toBeInTheDocument()
        expect(temperatureMetric).toHaveTextContent('Temperature')
    })

    it('displays critical status and highlights the critical metric', () => {
        const criticalJoint: JointTelemetry = {
            ...normalJoint,
            health_state: 'CRITICAL',
            health_metric: 'vibration',
        }

        const { container } = render(
            <JointTelemetryTile joint={criticalJoint} />
        )

        expect(screen.getByText('CRITICAL')).toBeInTheDocument()

        const criticalMetric = container.querySelector(
            '.telemetry-joint-metric.is-critical'
        )

        expect(criticalMetric).toBeInTheDocument()
        expect(criticalMetric).toHaveTextContent('Vibration')
    })

    it('displays an em dash for non-finite measurements', () => {
        const incompleteJoint: JointTelemetry = {
            ...normalJoint,
            temperature: Number.NaN,
        }

        render(<JointTelemetryTile joint={incompleteJoint} />)

        expect(screen.getByText('—')).toBeInTheDocument()
    })
})