
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import StatusBadge from './StatusBadge'

describe('StatusBadge', () => {
    it('renders a warning status', () => {
        render(<StatusBadge status="warning" />)

        expect(screen.getByText('WARNING')).toBeInTheDocument()
    })

    it('renders a critical status', () => {
        render(<StatusBadge status="critical" />)

        expect(screen.getByText('CRITICAL')).toBeInTheDocument()
    })

    it('normalizes status to uppercase', () => {
        render(<StatusBadge status="ok" />)

        expect(screen.getByText('OK')).toBeInTheDocument()
    })

    it('falls back to normal for unsupported statuses', () => {
        render(<StatusBadge status="unknown" />)

        expect(screen.getByText('NORMAL')).toBeInTheDocument()
    })
})