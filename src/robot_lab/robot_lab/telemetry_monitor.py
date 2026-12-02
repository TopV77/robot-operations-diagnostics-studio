import json
import math
import time

import rclpy
from rclpy.node import Node
from std_msgs.msg import String


class RobotTelemetryMonitor(Node):
    # These are demo warning thresholds only. They never reach motion or safety control.
    BASELINE_THRESHOLDS = {
        "temperature": 70.0,
        "robot_power_w": 400.0,
        "vibration": 0.3,
    }
    MAX_DEMO_DURATION_SECONDS = 15 * 60

    def __init__(self):
        super().__init__("robot_telemetry_monitor")
        self.thresholds = dict(self.BASELINE_THRESHOLDS)
        self.demo_expires_at = None
        self.subscription = self.create_subscription(
            String, "/robot/telemetry", self.process_telemetry, 10
        )
        self.threshold_command_subscription = self.create_subscription(
            String, "/robot/demo_thresholds", self.handle_threshold_command, 10
        )
        self.diagnostics_publisher = self.create_publisher(
            String, "/robot/diagnostics", 10
        )
        self.threshold_status_publisher = self.create_publisher(
            String, "/robot/demo_threshold_status", 10
        )
        self.timeout_timer = self.create_timer(1.0, self.check_demo_timeout)
        self.publish_threshold_status()
        self.get_logger().info("Robot telemetry monitor started (demo thresholds only)")

    def handle_threshold_command(self, message):
        try:
            command = json.loads(message.data)
            action = command.get("action")
            if action == "restore":
                self.restore_baseline("restored by dashboard")
                return
            if action == "status":
                self.publish_threshold_status()
                return
            if action != "apply":
                raise ValueError("action must be apply, restore, or status")

            values = command["thresholds"]
            requested = {
                "temperature": float(values["temperature"]),
                "robot_power_w": float(values["robotPowerW"]),
                "vibration": float(values["vibration"]),
            }
            limits = {"temperature": (0, 100), "robot_power_w": (0, 1000), "vibration": (0, 5)}
            for name, value in requested.items():
                low, high = limits[name]
                if not math.isfinite(value) or not low < value <= high:
                    raise ValueError(f"{name} must be greater than {low} and at most {high}")

            duration = int(command.get("timeout_seconds", self.MAX_DEMO_DURATION_SECONDS))
            if not 1 <= duration <= self.MAX_DEMO_DURATION_SECONDS:
                raise ValueError("timeout_seconds must be between 1 and 900")

            self.thresholds = requested
            self.demo_expires_at = time.monotonic() + duration
            self.get_logger().info(f"Demo warning thresholds applied for {duration} seconds")
            self.publish_threshold_status()
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
            self.get_logger().warning(f"Ignored invalid demo threshold command: {error}")

    def restore_baseline(self, reason):
        self.thresholds = dict(self.BASELINE_THRESHOLDS)
        self.demo_expires_at = None
        self.get_logger().info(f"Demo warning thresholds restored to baseline ({reason})")
        self.publish_threshold_status()

    def check_demo_timeout(self):
        if self.demo_expires_at is not None and time.monotonic() >= self.demo_expires_at:
            self.restore_baseline("15-minute backend timeout")

    def publish_threshold_status(self):
        remaining = (
            max(0, int(self.demo_expires_at - time.monotonic()))
            if self.demo_expires_at is not None else 0
        )
        status = {
            "demo_only": True,
            "active": self.demo_expires_at is not None,
            "thresholds": {
                "temperature": self.thresholds["temperature"],
                "robotPowerW": self.thresholds["robot_power_w"],
                "vibration": self.thresholds["vibration"],
            },
            "baseline": {
                "temperature": self.BASELINE_THRESHOLDS["temperature"],
                "robotPowerW": self.BASELINE_THRESHOLDS["robot_power_w"],
                "vibration": self.BASELINE_THRESHOLDS["vibration"],
            },
            "seconds_remaining": remaining,
        }
        message = String()
        message.data = json.dumps(status)
        self.threshold_status_publisher.publish(message)

    def process_telemetry(self, message):
        try:
            data = json.loads(message.data)
            temperature = float(data["temperature"])
            robot_power_w = float(data["robot_power_w"])
            vibration = float(data["vibration"])
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
            self.get_logger().warning(f"Ignored invalid telemetry message: {error}")
            return

        faults = []
        if temperature > self.thresholds["temperature"]:
            faults.append("TEMP_HIGH")
        if robot_power_w > self.thresholds["robot_power_w"]:
            faults.append("MOTOR_ROBOT_POWER_HIGH")
        if vibration > self.thresholds["vibration"]:
            faults.append("VIBRATION_HIGH")

        # These critical thresholds are fixed demo display levels, never safety limits.
        if not faults:
            status = "OK"
        elif temperature > 90 or robot_power_w > 550 or vibration > 4:
            status = "CRITICAL"
        else:
            status = "WARNING"

        diagnostics = {
            "robot_id": data.get("robot_id", "unknown"),
            "status": status,
            "faults": faults,
            "temperature": temperature,
            "robot_power_w": robot_power_w,
            "vibration": vibration,
            "demo_thresholds": self.thresholds,
            "demo_only": True,
        }
        output = String()
        output.data = json.dumps(diagnostics)
        self.diagnostics_publisher.publish(output)


def main(args=None):
    rclpy.init(args=args)
    node = RobotTelemetryMonitor()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
