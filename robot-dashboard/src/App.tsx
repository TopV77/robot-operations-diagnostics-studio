import { useEffect, useRef, useState } from 'react'
import * as ROSLIB from 'roslib'
import { ros, robotEnableService, servoEnableService } from './ros'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import './App.css'

interface Telemetry {
  temperature: number
  motorCurrent: number
  vibration: number
  state: string
  servoState: 'ON' | 'OFF'
}

interface Diagnostics {
  status: string
  faults: string[]
}

interface DiagnosticHistoryEntry {
  timestamp: string
  event: string
  status: string
  faultDuration: number | null
}

interface TelemetryHistoryEntry {
  timestamp: string
  temperature: number
  motorCurrent: number
  vibration: number
}

function App() {
  const [telemetry, setTelemetry] = useState<Telemetry>({
    temperature: 42.0,
    motorCurrent: 3.2,
    vibration: 0.15,
    state: 'RUNNING',
    servoState: 'ON'
  })

  const [lastTelemetryUpdate, setLastTelemetryUpdate] = useState<Date | null>(null)

  const [telemetryIsStale, setTelemetryIsStale] = useState(false)

  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryHistoryEntry[]>([])

  const [diagnostics, setDiagnostics] = useState<Diagnostics>({
    status: 'WAITING',
    faults: [],
  })

  const [activePage, setActivePage] = useState('Overview')

  const [diagnosticHistory, setDiagnosticHistory] = useState<DiagnosticHistoryEntry[]>([])

  const activeFaults = useRef<Map<string, string>>(new Map())

  useEffect(() => {
    const telemetryTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/telemetry',
      messageType: 'std_msgs/msg/String',
    })

    telemetryTopic.subscribe((message) => {
      const rosMessage = message as { data: string }
      const data = JSON.parse(rosMessage.data)

      setTelemetry({
        temperature: data.temperature,
        motorCurrent: data.motor_current,
        vibration: data.vibration,
        state: data.state,
        servoState: data.servo_state,
      })

      setLastTelemetryUpdate(new Date())

      const now = new Date()

      setTelemetryHistory((history) => [
        ...history.filter(
          (entry) => now.getTime() - new Date(entry.timestamp).getTime() < 15 * 60 * 1000
        ),
        {
          timestamp: now.toISOString(),
          temperature: data.temperature,
          motorCurrent: data.motor_current,
          vibration: data.vibration,
        },
      ])
    })

    const diagnosticsTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/diagnostics',
      messageType: 'std_msgs/msg/String',
    })

    diagnosticsTopic.subscribe((message) => {
      const rosMessage = message as { data: string }
      const data = JSON.parse(rosMessage.data)

      setDiagnostics({
        status: data.status,
        faults: data.faults,
      })

      const now = new Date()
      const currentFaults = new Set<string>(data.faults)
      const previousFaults = activeFaults.current

      currentFaults.forEach((fault) => {
        if (!previousFaults.has(fault)) {
          previousFaults.set(fault, now.toISOString())

          setDiagnosticHistory((history) => [
            ...history,
            {
              timestamp: now.toISOString(),
              event: `${fault} appeared`,
              status: data.status,
              faultDuration: null,
            },
          ])
        }
      })

      previousFaults.forEach((startedAt, fault) => {
        if (!currentFaults.has(fault)) {
          const durationMs = now.getTime() - new Date(startedAt).getTime()

          setDiagnosticHistory((history) => [
            ...history,
            {
              timestamp: now.toISOString(),
              event: `${fault} cleared`,
              status: data.status,
              faultDuration: durationMs,
            },
          ])

          previousFaults.delete(fault)
        }
      })
    })

    return () => {
      telemetryTopic.unsubscribe()
      diagnosticsTopic.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (lastTelemetryUpdate === null) {
      setTelemetryIsStale(true)
      return
    }

    setTelemetryIsStale(false)

    const timer = setTimeout(() => {
      setTelemetryIsStale(true)
    }, 5000)

    return () => clearTimeout(timer)
  }, [lastTelemetryUpdate])


  const startRobot = () => {
    robotEnableService.callService(
      { data: true },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not start robot:', result.message)
        }
      },
      (error) => {
        console.error('Start robot service error:', error)
      }
    )
  }

  const stopRobot = () => {
    robotEnableService.callService(
      { data: false },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not stop robot:', result.message)
        }
      },
      (error) => {
        console.error('Stop robot service error:', error)
      }
    )
  }

  const enableServo = () => {
    servoEnableService.callService(
      { data: true },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not enable servo:', result.message)
        }
      },
      (error) => {
        console.error('Enable servo service error:', error)
      }
    )
  }

  const disableServo = () => {
    servoEnableService.callService(
      { data: false },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not disable servo:', result.message)
        }
      },
      (error) => {
        console.error('Disable servo service error:', error)
      }
    )
  }

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>ROBOTICS</h2>
        <nav>
          {['Overview', 'Diagnostics', 'Telemetry', 'Settings'].map((page) => (
            <button
              key={page}
              className={activePage === page ? 'active' : ''}
              onClick={() => setActivePage(page)}
            >
              {page}
            </button>
          ))}
        </nav>
      </aside>

      <main className="main-content">
        <header>
          <div>
            <h1>Robot Operations</h1>
            <p>Monitoring and diagnostics platform</p>
          </div>
          <span>ROBOT 01</span>
        </header>

        {activePage === 'Overview' && (
          <section className="page-panel">
            <h2>System Overview</h2>

            <div className="robot-status">
              <span className="status-indicator"></span>
              Robot status: {telemetry.state}
              <span className={`diagnostic-badge ${diagnostics.status.toLowerCase()}`}>
                {diagnostics.status}
              </span>
            </div>

            <div className="connection-status">
              Telemetry: {telemetryIsStale ? 'Stale' : 'Live'}
            </div>

            <div className="servo-status">
              Servo drives: {telemetry.servoState}
            </div>

            <div className="robot-controls">
              <button
                onClick={startRobot}
                disabled={telemetry.servoState === 'OFF'}
              >
                Start Robot
              </button>

              <button onClick={stopRobot}>
                Stop Robot
              </button>

              <button onClick={enableServo}>
                Servo ON
              </button>

              <button onClick={disableServo}>
                Servo OFF
              </button>
            </div>

            <div className="telemetry-grid">
              <div className="telemetry-card">
                <p>Temperature</p>
                <h3>{telemetry.temperature.toFixed(1)} <span>°C</span></h3>
                <small>Motor temperature</small>
              </div>

              <div className="telemetry-card">
                <p>Motor Current</p>
                <h3>{telemetry.motorCurrent.toFixed(1)} <span>A</span></h3>
                <small>Current consumption</small>
              </div>

              <div className="telemetry-card">
                <p>Vibration</p>
                <h3>{telemetry.vibration.toFixed(2)}</h3>
                <small>Motor vibration</small>
              </div>
            </div>

            <div className="telemetry-card diagnostics-card">
              <p>Diagnostics</p>
              <h3>
                <span className={`diagnostic-badge ${diagnostics.status.toLowerCase()}`}>
                  {diagnostics.status}
                </span>
              </h3>
              {diagnostics.faults.length === 0 ? (
                <small>No active faults</small>
              ) : (
                <>
                  <small>Active faults: {diagnostics.faults.length}</small>
                  <ul>
                    {diagnostics.faults.map((fault) => (
                      <li key={fault}>{fault}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <button
              onClick={() => setTelemetry({
                temperature: 52.0,
                motorCurrent: 3.7,
                vibration: 0.22,
                state: 'RUNNING',
                servoState: 'ON'
              })}
            >
              Simulate warning
            </button>

            <button
              onClick={() => setTelemetry({
                temperature: 58.0,
                motorCurrent: 4.7,
                vibration: 0.38,
                state: 'RUNNING',
                servoState: 'ON'
              })}>
              Simulate critical
            </button>
          </section>
        )}

        {activePage === 'Diagnostics' && (
          <section className="page-panel">
            <h2>Diagnostics</h2>

            <section>
              <h3>Temperature trend</h3>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={telemetryHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="timestamp"
                    tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                  />
                  <YAxis unit="°C" />
                  <Tooltip
                    labelFormatter={(value) =>
                      new Date(String(value)).toLocaleTimeString()
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature"
                    stroke="#e76f51"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </section>

            {diagnosticHistory.length === 0 ? (
              <p>Waiting for diagnostic updates from ROS...</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Event</th>
                    <th>Status</th>
                    <th>Fault duration</th>
                  </tr>
                </thead>

                <tbody>
                  {diagnosticHistory.map((entry, index) => {
                    const entryDate = new Date(entry.timestamp).toLocaleDateString()
                    const previousDate =
                      index > 0
                        ? new Date(diagnosticHistory[index - 1].timestamp).toLocaleDateString()
                        : null

                    return (
                      <>
                        {entryDate !== previousDate && (
                          <tr key={`date-${entryDate}`}>
                            <th colSpan={4}>{entryDate}</th>
                          </tr>
                        )}

                        <tr key={`event-${index}`}>
                          <td>{new Date(entry.timestamp).toLocaleTimeString()}</td>
                          <td>{entry.event}</td>
                          <td>{entry.status}</td>
                          <td>
                            {entry.faultDuration === null
                              ? '—'
                              : `${Math.floor(entry.faultDuration / 60000)} min ${Math.floor(
                                (entry.faultDuration % 60000) / 1000
                              )} sec`}
                          </td>
                        </tr>
                      </>
                    )
                  })}
                </tbody>
              </table>
            )}
          </section>
        )}

        {activePage === 'Telemetry' && (
          <section className="page-panel">
            <h2>Telemetry</h2>

            <p>
              Last update:{' '}
              {lastTelemetryUpdate
                ? lastTelemetryUpdate.toLocaleTimeString()
                : 'Waiting for telemetry'}
            </p>

            {telemetryIsStale && (
              <p role="alert">
                Telemetry is stale - no update received in the last 5 seconds.
              </p>
            )}

            {telemetry ? (
              <div className="telemetry-grid">
                <article>
                  <h3>Temperature</h3>
                  <p>{telemetry.temperature.toFixed(1)} °C</p>
                </article>

                <article>
                  <h3>Motor current</h3>
                  <p>{telemetry.motorCurrent.toFixed(2)} A</p>
                </article>

                <article>
                  <h3>Vibration</h3>
                  <p>{telemetry.vibration.toFixed(3)}</p>
                </article>

                <article>
                  <h3>Robot state</h3>
                  <p>{telemetry.state}</p>
                </article>

                <article>
                  <h3>Servo state</h3>
                  <p>{telemetry.servoState}</p>
                </article>
              </div>
            ) : (
              <p>Waiting for telemetry from ROS...</p>
            )}
          </section>
        )}

        {activePage === 'Settings' && (
          <section className="page-panel">
            <h2>Settings</h2>
            <p>Robot and diagnostic settings will go here.</p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App