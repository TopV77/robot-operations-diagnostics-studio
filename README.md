# Industrial Robot Monitoring & Diagnostics Dashboard

A simulation-based industrial robotics HMI for monitoring robot operating conditions, visualising joint-level telemetry and identifying diagnostic warnings in real time.

The project combines **ROS 2, a TypeScript backend and a React dashboard** to explore the design and implementation of operator-facing interfaces for industrial robotics.

## Project Overview

Industrial robot operators need clear, actionable information about robot status, performance and potential faults.

This project explores how telemetry and diagnostic information can be transformed into an intuitive monitoring interface that supports operational awareness and troubleshooting.

The system simulates an industrial robot and streams its telemetry and diagnostic information to a web-based dashboard.

## System Architecture

```text
              ROS 2 Simulation
                     |
          +----------+----------+
          |          |          |
       Telemetry  Diagnostics  Task
       Publisher   Monitor   Simulator
          |          |          |
          +----------+----------+
                     |
                 ROS Topics
                     |
                rosbridge
                     |
                WebSocket
                     |
              Node.js Backend
                     |
          +----------+----------+
          |                     |
       REST API             WebSocket
          |                     |
          +----------+----------+
                     |
               React Dashboard
```

### System Components

| Component | Technology | Responsibility |
|---|---|---|
| Robot simulation | ROS 2 / Python | Generates robot telemetry and simulated operating conditions |
| Communication layer | rosbridge / ROSLIB | Transfers ROS messages over WebSocket |
| Backend | Node.js / TypeScript | Validates, processes and distributes robot data |
| Data validation | Zod | Ensures incoming telemetry follows defined data contracts |
| Frontend | React / TypeScript | Presents robot status, diagnostics and joint-level information |
| Visualisation | Recharts | Displays telemetry and diagnostic trends |

## Key Features

### Robot Monitoring

- Live robot operating status
- Temperature monitoring
- Estimated robot power consumption
- Vibration monitoring
- Servo status
- Operating load mode

### Joint-Level Diagnostics

Monitoring of six simulated robot joints:

- Joint operating state
- Health status
- Load
- Temperature
- Motor current
- Torque
- Vibration

### Diagnostic Information

- Overall diagnostic status
- Fault identification
- Warning thresholds
- Diagnostic feedback

### Real-Time Communication

- ROS 2 telemetry and diagnostics publishers
- REST API for retrieving robot information
- WebSocket streaming for live frontend updates
- Automatic ROSbridge reconnection
- Recovery of topic subscriptions after reconnection

## Technology Stack

**Robotics**
- ROS 2 Lyrical
- Python
- rclpy
- rosbridge_suite

**Backend**
- Node.js
- TypeScript
- Express 5
- ROSLIB.js
- WebSocket (`ws`)
- Zod

**Frontend**
- React 19
- TypeScript
- Vite
- Recharts
- Lucide React
- IBM Plex Sans / IBM Plex Mono

## Repository Structure

```text
robot_ws/
│
├── src/
│   └── robot_lab/
│       ├── robot_lab/
│       │   ├── telemetry_publisher.py
│       │   ├── telemetry_monitor.py
│       │   └── task_simulator.py
│       ├── package.xml
│       └── setup.py
│
├── backend/
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── ros-bridge.ts
│   │   ├── robot-schemas.ts
│   │   └── *.test.ts
│   └── README.md
│
└── robot-dashboard/
    ├── src/
    ├── package.json
    └── vite.config.ts
```

## Getting Started

### Requirements

- ROS 2 Lyrical
- Python
- Node.js and npm
- rosbridge_server
- A modern web browser

### 1. Build the ROS 2 package

From the workspace root:

```bash
cd ~/robot_ws

colcon build --packages-select robot_lab

source install/setup.bash
```

### 2. Start the ROS 2 simulation

Run the nodes in separate terminals after sourcing the workspace.

Telemetry publisher:

```bash
ros2 run robot_lab telemetry_publisher
```

Telemetry monitor:

```bash
ros2 run robot_lab telemetry_monitor
```

Task simulator:

```bash
ros2 run robot_lab task_simulator
```

### 3. Start rosbridge

Start the `rosbridge_websocket` server using your installed ROS 2 rosbridge launch configuration.

The default backend connection is:

```text
ws://192.168.64.2:9090
```

### 4. Start the backend

```bash
cd ~/robot_ws/backend

npm install
npm run dev
```

Backend API:

```text
http://localhost:3001/api
```

### 5. Start the frontend

```bash
cd ~/robot_ws/robot-dashboard

npm install
npm run dev
```

Open the Vite development URL shown in the terminal, normally:

```text
http://localhost:5173
```

## Backend API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Backend and ROS connection status |
| GET | `/api/robots` | Available robots |
| GET | `/api/robots/:id/telemetry` | Latest robot telemetry |
| GET | `/api/robots/:id/diagnostics` | Latest diagnostic information |
| WS | `/api/stream` | Live telemetry and diagnostics updates |

See [Backend Documentation](backend/README.md) for implementation details, data contracts and testing instructions.

## Testing

The backend includes automated tests for:

- Telemetry schema validation
- Diagnostics schema validation
- REST API endpoints
- WebSocket initial data delivery
- Live WebSocket updates

Run the backend tests:

```bash
cd backend
npm test
```

Build the backend:

```bash
npm run build
```

The ROS-to-backend integration has also been manually verified, including live data delivery and recovery after a rosbridge disconnection.

## Project Scope and Limitations

This is a simulation-based monitoring and diagnostics project.

- Robot telemetry is simulated.
- Power consumption values are estimates.
- Diagnostic thresholds are demonstration values.
- The system does not control a physical industrial robot.
- It does not implement certified functional safety or emergency-stop functionality.

The interface and diagnostic concepts are intended for HMI exploration and software development, not as a replacement for certified industrial control or safety systems.

## Project Goals

This project explores the intersection of:

- User experience engineering
- Industrial human-machine interfaces
- Robotics monitoring and diagnostics
- Real-time data visualisation
- ROS 2 integration
- Frontend and backend development

The objective is to demonstrate how UX principles and software engineering can be applied to industrial robotics interfaces.