
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";

import { EventEmitter } from "node:events";
import { createRobotServer } from "./app.js";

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

const robotServer = createRobotServer({
    robotEvents,
    getRosConnectionStatus: () => true,
    getLatestTelemetry: () => mockTelemetry,
    getLatestDiagnostics: () => mockDiagnostics,
    getLatestDemoThresholdStatus: () => null,
    publishDemoThresholdCommand: () => { },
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
});
