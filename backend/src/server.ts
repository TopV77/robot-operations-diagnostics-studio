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

import type { RobotEvent } from "./ros-bridge.js";
import { MissionStore } from "./mission-store.js";

// Create the mission store.
const missionStore = new MissionStore();

// Seed the store if ROS already has a mission.
const initialMission = getLatestMissionState();

if (initialMission) {
    missionStore.update(initialMission);
}

// Listen for mission updates coming from ROS.
robotEvents.on("update", (event: RobotEvent) => {
    if (event.type === "mission_state") {
        missionStore.update(event.data);
    }
});

const { server } = createRobotServer({
    robotEvents,
    getRosConnectionStatus,
    getLatestTelemetry,
    getLatestDiagnostics,
    getLatestDemoThresholdStatus,
    getLatestMissionState,
    publishDemoThresholdCommand,

    // Mission store getters.
    getCurrentMission: () => missionStore.getCurrentMission(),
    getQueuedMissions: () => missionStore.getQueuedMissions(),
    getMissionHistory: () => missionStore.getMissionHistory(),
    getTaskHistory: () => missionStore.getTaskHistory(),
});

const PORT = Number(process.env.PORT || 3001);

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Robot API running on port ${PORT}`);
    console.log(`REST API: http://localhost:${PORT}/api`);
    console.log(`Live stream: ws://localhost:${PORT}/api/stream`);
});
