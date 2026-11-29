import json

import rclpy
from rclpy.node import Node
from std_msgs.msg import String


class RobotTelemetryMonitor(Node):

    def __init__(self):
        super().__init__("robot_telemetry_monitor")

        self.subscription = self.create_subscription(
            String, "/robot/telemetry", self.process_telemetry, 10
        )

        self.diagnostics_publisher = self.create_publisher(
            String, "/robot/diagnostics", 10
        )

        self.get_logger().info("Robot telemetry monitor started")

    def process_telemetry(self, message):
        data = json.loads(message.data)

        temperature = data["temperature"]
        current = data["motor_current"]
        vibration = data["vibration"]

        faults = []

        if temperature > 70:
            faults.append("TEMP_HIGH")

        if current > 3.9:
            faults.append("MOTOR_CURRENT_HIGH")

        if vibration > 0.24:
            faults.append("VIBRATION_HIGH")

        if len(faults) == 0:
            status = "OK"
        elif temperature > 90 or current > 4.5 or vibration > 0.35:
            status = "CRITICAL"
        else:
            status = "WARNING"

        diagnostics = {
            "robot_id": data["robot_id"],
            "status": status,
            "faults": faults,
            "temperature": temperature,
            "motor_current": current,
            "vibration": vibration,
        }

        diagnostic_message = String()
        diagnostic_message.data = json.dumps(diagnostics)

        self.diagnostics_publisher.publish(diagnostic_message)

        self.get_logger().info(
            f"Robot: {data['robot_id']} | "
            f"Temperature: {temperature} C | "
            f"Current: {current} A | "
            f"Vibration: {vibration} | "
            f"Status: {status} | "
            f"Faults: {faults}"
        )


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
