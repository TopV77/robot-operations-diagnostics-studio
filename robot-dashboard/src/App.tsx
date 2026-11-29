import { useEffect, useState } from 'react'
import * as ROSLIB from 'roslib'
import { ros } from './ros'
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

function App() {
  const [telemetry, setTelemetry] = useState<Telemetry>({
    temperature: 42.0,
    motorCurrent: 3.2,
    vibration: 0.15,
    state: 'RUNNING',
    servoState: 'ON'
  })

  const [diagnostics, setDiagnostics] = useState<Diagnostics>({
    status: 'WAITING',
    faults: [],
  })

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
    })

    return () => {
      telemetryTopic.unsubscribe()
      diagnosticsTopic.unsubscribe()
    }
  }, [])

  const startRobot = () => {
    setTelemetry({
      ...telemetry,
      state: 'RUNNING',
      servoState: 'ON'
    })
  }

  const stopRobot = () => {
    setTelemetry({
      ...telemetry,
      state: 'STOPPED',
      servoState: 'OFF'
    })
  }

  const enableServo = () => {
    setTelemetry({
      ...telemetry,
      servoState: 'ON'
    })
  }

  const disableServo = () => {
    setTelemetry({
      ...telemetry,
      state: 'STOPPED',
      servoState: 'OFF'
    })
  }

  const activeFaults = []

  if (telemetry.temperature > 48) {
    activeFaults.push('TEMP_HIGH')
  }

  if (telemetry.motorCurrent > 3.9) {
    activeFaults.push('MOTOR_CURRENT_HIGH')
  }

  if (telemetry.vibration > 0.24) {
    activeFaults.push('VIBRATION_HIGH')
  }

  const diagnosticStatus =
    telemetry.temperature > 55 ||
      telemetry.motorCurrent > 4.5 ||
      telemetry.vibration > 0.35
      ? 'CRITICAL'
      : telemetry.temperature > 48 ||
        telemetry.motorCurrent > 3.9 ||
        telemetry.vibration > 0.24
        ? 'WARNING'
        : 'OK'

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>ROBOTICS</h2>
        <nav>
          <p>Overview</p>
          <p>Diagnostics</p>
          <p>Telemetry</p>
          <p>Settings</p>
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

        <section className="overview">
          <h2>System Overview</h2>

          <div className="robot-status">
            <span className="status-indicator"></span>
            Robot status: {telemetry.state}
            <span className={`diagnostic-badge ${diagnosticStatus.toLowerCase()}`}>
              {diagnosticStatus}
            </span>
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
              <h3>{telemetry.vibration.toFixed(2)} <span>mm/s</span></h3>
              <small>Motor vibration</small>
            </div>
          </div>

          <div className="faults-panel">
            <h2>Active Faults</h2>

            {activeFaults.length === 0 ? (
              <p>No active faults detected.</p>
            ) : (
              activeFaults.map((fault) => (
                <div className="fault-item" key={fault}>
                  {fault}
                </div>
              ))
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
      </main>
    </div>
  )
}

export default App