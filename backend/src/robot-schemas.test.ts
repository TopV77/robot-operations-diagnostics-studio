import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
    RobotTelemetrySchema,
    RobotDiagnosticsSchema,
} from "./robot-schemas.js";

describe("RobotTelemetrySchema", () => {
    it("accepts valid robot telemetry", () => {
        const telemetry = {
            robot_id: "robot_01",
            load_mode: "HEAVY",
            state: "RUNNING",
            temperature: 35.67,
            robot_power_w: 458,
            vibration: 0.398,
            timestamp: 1244,
            servo_state: "ON",
            joints: [
                {
                    name: "Joint 1 - Base",
                    state: "ON",
                    health_state: "NORMAL",
                    health_metric: null,
                    load: 65.6,
                    temperature: 35.44,
                    current: 1.09,
                    torqueNm: 231.97,
                    vibration: 0.294,
                },
            ],
        };

        assert.equal(
            RobotTelemetrySchema.safeParse(telemetry).success,
            true
        );
    });

    it("rejects telemetry with a missing temperature", () => {
        const telemetry = {
            robot_id: "robot_01",
            load_mode: "HEAVY",
            state: "RUNNING",
            robot_power_w: 458,
            vibration: 0.398,
            timestamp: 1244,
            servo_state: "ON",
            joints: [],
        };

        assert.equal(
            RobotTelemetrySchema.safeParse(telemetry).success,
            false
        );
    });
});

describe("RobotDiagnosticsSchema", () => {
    it("accepts valid diagnostics", () => {
        const diagnostics = {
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
        };

        assert.equal(
            RobotDiagnosticsSchema.safeParse(diagnostics).success,
            true
        );
    });

    it("rejects diagnostics with an invalid faults field", () => {
        const diagnostics = {
            robot_id: "robot_01",
            status: "OK",
            faults: "NONE",
            temperature: 35.03,
            robot_power_w: 80,
            vibration: 0.051,
            demo_thresholds: {
                temperature: 70,
                robot_power_w: 400,
                vibration: 0.3,
            },
            demo_only: true,
        };

        assert.equal(
            RobotDiagnosticsSchema.safeParse(diagnostics).success,
            false
        );
    });
});