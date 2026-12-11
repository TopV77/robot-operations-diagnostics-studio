# Robot Diagnostics Backend

Node.js and TypeScript backend connecting a ROS 2 industrial robot simulation to a React-based monitoring dashboard.

The backend receives robot telemetry and diagnostic messages through ROSbridge, validates incoming data, exposes REST API endpoints and streams live updates to connected frontend clients.

## Architecture

```text
ROS 2 Simulation
      |
      | ROS topics
      v
  rosbridge
      |
      | WebSocket
      v
Node.js Backend
      |
      +---- Zod validation
      |
      +---- REST API
      |
      +---- WebSocket stream
                 |
                 v
          React Dashboard
```

### Technology Stack

- **Node.js** – JavaScript runtime
- **TypeScript** – Backend implementation
- **Express 5** – REST API
- **WebSocket (ws)** – Live client communication
- **ROSLIB.js** – ROS 2 communication through rosbridge
- **Zod** – Runtime validation of incoming ROS messages
- **Node.js test runner** – Automated tests

## ROS 2 Integration

The backend connects to a ROSbridge WebSocket server.

Default connection:

```text
ws://192.168.64.2:9090
```

The connection URL can be configured through the `ROSBRIDGE_URL` environment variable.

### Subscribed Topics

| Topic | Message type | Description |
|---|---|---|
| `/robot/telemetry` | `std_msgs/msg/String` | Robot operating data and joint telemetry |
| `/robot/diagnostics` | `std_msgs/msg/String` | Robot diagnostic status and fault information |

Incoming JSON messages are validated using Zod schemas before being passed to the API or frontend.

### Telemetry Data

The telemetry message contains:

- Robot ID
- Operating state and load mode
- Robot temperature
- Estimated robot power consumption
- Vibration
- Servo state
- Six joint records

Each joint record contains its state, health status, load, temperature, current, torque and vibration.

### Diagnostic Data

The diagnostics message contains:

- Overall diagnostic status
- Fault identifiers
- Temperature
- Estimated robot power consumption
- Vibration
- Configurable demonstration thresholds

**Note:** The threshold values and robot power estimates are simulation data, not certified industrial safety limits or hardware measurements.

## REST API

The backend exposes the following endpoints.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | API and ROS connection status, telemetry availability and freshness |
| GET | `/api/robots` | Lists available robots |
| GET | `/api/robots/:id/telemetry` | Returns the latest telemetry |
| GET | `/api/robots/:id/diagnostics` | Returns the latest diagnostic information |

Example:

```bash
curl http://localhost:3001/api/health
```

Example response:

```json
{
  "api": "online",
  "rosConnected": true,
  "telemetryAvailable": true,
  "telemetryStale": false,
  "telemetryAgeMs": 659
}
```

## WebSocket API

Endpoint:

```text
ws://localhost:3001/api/stream
```

The WebSocket connection provides:

- Initial telemetry and diagnostics snapshots when available.
- Live telemetry updates.
- Live diagnostic updates.

Messages use the following structure:

```json
{
  "type": "telemetry",
  "data": {}
}
```

The `type` field identifies the message as either `telemetry` or `diagnostics`.

## Connection Resilience

The backend implements automatic ROSbridge reconnection.

When the connection closes:

1. The backend detects the disconnection.
2. Cached telemetry and diagnostics are cleared.
3. A reconnection attempt is scheduled after three seconds.
4. Failed attempts trigger another retry.
5. After reconnection, ROSLIB automatically restores topic subscriptions.

The backend exposes the connection state through the health endpoint.

## Installation

Requirements:

- Node.js
- npm
- ROS 2 with rosbridge_server
- A running ROS 2 robot simulation publishing the required topics

Install dependencies:

```bash
npm install
```

## Configuration

The backend supports the following environment variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | Backend HTTP port |
| `ROSBRIDGE_URL` | `ws://192.168.64.2:9090` | ROSbridge WebSocket URL |

Example:

```bash
export PORT=3001
export ROSBRIDGE_URL=ws://192.168.64.2:9090
```

## Running the Backend

Start the development server:

```bash
npm run dev
```

Build the TypeScript project:

```bash
npm run build
```

Run the compiled backend:

```bash
npm start
```

The API is available at:

```text
http://localhost:3001/api
```

The live WebSocket stream is available at:

```text
ws://localhost:3001/api/stream
```

## Testing

Run the automated test suite:

```bash
npm test
```

The tests cover:

- Telemetry schema validation
- Diagnostics schema validation
- REST API health status
- Robot listing
- Telemetry and diagnostics endpoints
- Unknown robot handling
- Initial WebSocket snapshots
- Live WebSocket updates

The test suite uses mocked ROS dependencies to test the API independently of a running ROS environment.

The real ROS integration has also been manually verified, including:

- ROSbridge connectivity
- Live telemetry and diagnostics reception
- REST responses containing real simulation data
- WebSocket delivery of live updates
- Recovery after stopping and restarting rosbridge

## Project Structure

```text
backend/
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── ros-bridge.ts
│   ├── robot-schemas.ts
│   ├── robot-schemas.test.ts
│   ├── server.test.ts
│   └── websocket.test.ts
├── package.json
├── tsconfig.json
└── README.md
```

## Scope

This backend is part of a simulation-based industrial robotics monitoring and diagnostics portfolio project.

It demonstrates ROS 2 integration, structured data validation, API development, real-time communication and connection recovery.

It is not a certified industrial robot controller or safety system.