import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRobotServer } from "./app.js";
import type { MissionState } from "./ros-bridge.js";
import type { TaskExecution } from "./mission-store.js";

const robotEvents = new EventEmitter();

const mockTelemetry = {
    robot_id: "robot_01",
    load_mode: "HEAVY",
    state: "RUNNING",
    temperature: 35.67,
    robot_power_w: 458,
    vibration: 0.398,
    timestamp: 1244,
    servo_state: "ON",
    joints: Array.from({ length: 6 }, (_, index) => ({
        name: `Joint ${index + 1}`,
        state: "ON",
        health_state: "NORMAL",
        health_metric: null,
        load: 50,
        temperature: 35,
        current: 1,
        torqueNm: 100,
        vibration: 0.2,
    })),
    receivedAt: new Date().toISOString(),
};

const mockDiagnostics = {
    robot_id: "robot_01",
    status: "OK",
    faults: [],
    temperature: 35.03,
    robot_power_w: 80,
    vibration: 0.051,
    demo_thresholds: {
        temperature: 70,
        robot_power_w: 400,
        vibration: 0.3,
    },
    demo_only: true,
    receivedAt: new Date().toISOString(),
};

const mockMission: MissionState = {
    robot_id: "robot_01",
    mission_id: "M-2026-0086",
    mission_name: "Transport component",
    status: "EXECUTING",
    destination: "Assembly Station B",
    started_at: "2026-12-22T02:18:33.904081+00:00",
    completed_at: null,
    elapsed_seconds: 6,
    progress: 23,
    current_step: 1,
    total_steps: 4,
    current_action: "Navigate to pickup",
    steps: [
        {
            id: 1,
            task_id: "T-001",
            name: "Navigate to pickup",
            status: "ACTIVE",
        },
    ],
    queued_missions: [
        {
            mission_id: "M-2026-0087",
            mission_name: "Move empty carrier",
            destination: "Storage Area A",
            status: "QUEUED",
        },
    ],
};

const mockQueuedMissions = mockMission.queued_missions;

const mockMissionHistory: MissionState[] = [];

const mockTaskHistory: TaskExecution[] = [
    {
        robot_id: "robot_01",
        mission_id: "M-2026-0085",
        task_id: "T-001",
        task_name: "Navigate to pickup",
        status: "COMPLETED",
        started_at: "2026-12-22T02:10:00.000Z",
        completed_at: "2026-12-22T02:10:08.000Z",
    },
];

const robotServer = createRobotServer({
    robotEvents,
    getRosConnectionStatus: () => true,
    getLatestTelemetry: () => mockTelemetry,
    getLatestDiagnostics: () => mockDiagnostics,
    getLatestDemoThresholdStatus: () => null,
    publishDemoThresholdCommand: () => { },

    getCurrentMission: () => mockMission,
    getQueuedMissions: () => mockQueuedMissions,
    getMissionHistory: () => mockMissionHistory,
    getTaskHistory: () => mockTaskHistory,
    getLatestMissionState: () => mockMission,
});

let API_URL = "";

before(async () => {
    await new Promise<void>((resolve, reject) => {
        robotServer.server.once("error", reject);

        robotServer.server.listen(0, "127.0.0.1", () => {
            resolve();
        });
    });

    const address = robotServer.server.address();

    if (!address || typeof address === "string") {
        throw new Error("Could not determine test server address");
    }

    API_URL = `http://127.0.0.1:${address.port}/api`;
});

after(async () => {
    robotServer.dispose();

    await new Promise<void>((resolve) => {
        robotServer.wss.close(() => resolve());
    });

    await new Promise<void>((resolve, reject) => {
        robotServer.server.close((error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });
    });
});

describe("Robot REST API", () => {
    it("returns a healthy API status", async () => {
        const response = await fetch(`${API_URL}/health`);
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.equal(data.api, "online");
        assert.equal(typeof data.rosConnected, "boolean");
        assert.equal(typeof data.telemetryAvailable, "boolean");
        assert.equal(typeof data.telemetryStale, "boolean");
    });

    it("returns the available robots", async () => {
        const response = await fetch(`${API_URL}/robots`);
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.ok(Array.isArray(data));

        assert.ok(
            data.some((robot: { id: string }) =>
                robot.id === "robot_01"
            )
        );
    });

    it("returns telemetry for robot_01", async () => {
        const response = await fetch(
            `${API_URL}/robots/robot_01/telemetry`
        );
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.equal(data.robot_id, "robot_01");
        assert.ok(Array.isArray(data.joints));
        assert.equal(data.joints.length, 6);
        assert.equal(typeof data.temperature, "number");
    });

    it("returns diagnostics for robot_01", async () => {
        const response = await fetch(
            `${API_URL}/robots/robot_01/diagnostics`
        );
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.equal(data.robot_id, "robot_01");
        assert.ok(Array.isArray(data.faults));
        assert.equal(typeof data.demo_only, "boolean");
    });

    it("returns 404 for an unknown robot", async () => {
        const response = await fetch(
            `${API_URL}/robots/unknown_robot/telemetry`
        );

        assert.equal(response.status, 404);
    });

    it("returns the current mission for robot_01", async () => {
        const response = await fetch(
            `${API_URL}/robots/robot_01/mission`
        );
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.equal(data.mission_id, "M-2026-0086");
        assert.equal(data.status, "EXECUTING");
        assert.equal(data.destination, "Assembly Station B");
    });

    it("returns the queued missions for robot_01", async () => {
        const response = await fetch(
            `${API_URL}/robots/robot_01/missions/queue`
        );
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.ok(Array.isArray(data));
        assert.equal(data.length, 1);
        assert.equal(data[0].mission_id, "M-2026-0087");
    });

    it("returns mission history for robot_01", async () => {
        const response = await fetch(
            `${API_URL}/robots/robot_01/missions/history`
        );
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.ok(Array.isArray(data));
    });

    it("returns task history for robot_01", async () => {
        const response = await fetch(
            `${API_URL}/robots/robot_01/tasks/history`
        );
        const data = await response.json();

        assert.equal(response.status, 200);
        assert.ok(Array.isArray(data));
        assert.equal(data.length, 1);
        assert.equal(data[0].task_id, "T-001");
        assert.equal(data[0].status, "COMPLETED");
    });
});
