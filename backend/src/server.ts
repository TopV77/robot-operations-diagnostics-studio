
import { createRobotServer } from "./app.js";

import {
    robotEvents,
    getRosConnectionStatus,
    getLatestTelemetry,
    getLatestDiagnostics,
    getLatestDemoThresholdStatus,
    publishDemoThresholdCommand,
    getLatestMissionState,
} from "./ros-bridge.js";

const { server } = createRobotServer({
    robotEvents,
    getRosConnectionStatus,
    getLatestTelemetry,
    getLatestDiagnostics,
    getLatestDemoThresholdStatus,
    getLatestMissionState,
    publishDemoThresholdCommand,
});

const PORT = Number(process.env.PORT || 3001);

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Robot API running on port ${PORT}`);
    console.log(`REST API: http://localhost:${PORT}/api`);
    console.log(`Live stream: ws://localhost:${PORT}/api/stream`);
});
