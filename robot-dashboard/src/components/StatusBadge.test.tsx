
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import StatusBadge from './StatusBadge'

describe('StatusBadge', () => {
    it('renders warning status', () => {
        render(<StatusBadge status="warning" />)

        expect(screen.getByText('WARNING')).toBeInTheDocument()
    })

    it('renders critical status', () => {
        render(<StatusBadge status="critical" />)

        expect(screen.getByText('CRITICAL')).toBeInTheDocument()
    })

    it('normalizes uppercase status', () => {
        render(<StatusBadge status="WARNING" />)

        expect(screen.getByText('WARNING')).toBeInTheDocument()
    })

    it('uses unknown as fallback for unsupported status', () => {
        render(<StatusBadge status="unsupported" />)

        expect(screen.getByText('UNKNOWN')).toBeInTheDocument()
    })
})