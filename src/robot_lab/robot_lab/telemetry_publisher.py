from email.mime import message
import json
import rclpy
from rclpy.node import Node
from std_msgs.msg import String
from example_interfaces.srv import SetBool
from datetime import datetime


class RobotTelemetryPublisher(Node):

    def __init__(self):
        super().__init__("robot_telemetry_publisher")

        self.publisher = self.create_publisher(String, "/robot/telemetry", 10)

        self.publisher = self.create_publisher(String, "/robot/telemetry", 10)

        self.task_subscription = self.create_subscription(
            String, "/robot/task_mode", self.task_mode_callback, 10
        )

        self.timer = self.create_timer(1.0, self.publish_telemetry)
        self.counter = 0
        self.robot_enabled = True
        self.servo_enabled = True
        self.ambient_temperature = 25.0
        self.temperature = 35.0
        self.operating_mode = "NORMAL"
        self.heating_coefficient = 1.5
        self.cooling_coefficient = 0.02

        self.service = self.create_service(
            SetBool, "/robot/set_enabled", self.set_enabled
        )

        self.servo_service = self.create_service(
            SetBool, "/robot/set_servo_enabled", self.set_servo_enabled
        )

        self.get_logger().info("Robot telemetry publisher started")

    def task_mode_callback(self, message):
        self.operating_mode = message.data
        self.get_logger().info(f"Received task mode: {self.operating_mode}")

    def set_servo_enabled(self, request, response):
        self.servo_enabled = request.data

        if not self.servo_enabled:
            self.robot_enabled = False

        response.success = True
        response.message = "Servo enabled" if request.data else "Servo disabled"

        self.get_logger().info(response.message)
        return response

    def set_enabled(self, request, response):
        self.robot_enabled = request.data

        response.success = True
        response.message = "Robot enabled" if request.data else "Robot stopped"

        self.get_logger().info(response.message)

        return response

    def publish_telemetry(self):
        t = self.counter

        load = 0.0

        if self.robot_enabled and self.servo_enabled:

            if self.operating_mode == "NORMAL":
                load = 0.5

            elif self.operating_mode == "HEAVY":
                load = 0.9

            current = 1.0 + (4.1 * load)
            vibration = 0.05 + (0.38 * load)

        else:
            current = 0.0
            vibration = 0.0

        heat_generated = self.heating_coefficient * load

        heat_dissipated = self.cooling_coefficient * (
            self.temperature - self.ambient_temperature
        )

        self.temperature += heat_generated - heat_dissipated

        self.temperature = max(self.temperature, self.ambient_temperature)

        self.temperature = min(self.temperature, 100.0)

        telemetry = {
            "robot_id": "robot_01",
            "state": "RUNNING" if self.robot_enabled else "STOPPED",
            "temperature": round(self.temperature, 2),
            "motor_current": round(current, 2),
            "vibration": round(vibration, 2),
            "timestamp": t,
            "servo_state": "ON" if self.servo_enabled else "OFF",
        }

        message = String()
        message.data = json.dumps(telemetry)

        self.publisher.publish(message)

        self.get_logger().info(message.data)

        readable_time = datetime.now().astimezone().isoformat(timespec="milliseconds")
        self.get_logger().info(f"{readable_time} | {message.data}")

        self.counter += 1


def main(args=None):
    rclpy.init(args=args)
    node = RobotTelemetryPublisher()

    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
