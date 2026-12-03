import json
import math
import rclpy
from rclpy.node import Node
from std_msgs.msg import String
from example_interfaces.srv import SetBool
from datetime import datetime


class RobotTelemetryPublisher(Node):

    def __init__(self):
        super().__init__("robot_telemetry_publisher")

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
        self.joint_temperatures = [35.0, 36.0, 34.0, 33.0, 32.0, 31.0]
        self.joint_current_weights = [1.4, 1.3, 1.1, 0.8, 0.7, 0.6]
        self.joint_torque_ratings_nm = [
            433.0,  # Joint 1: Base
            433.0,  # Joint 2: Shoulder
            204.0,  # Joint 3: Elbow
            54.0,  # Joint 4: Wrist 1
            54.0,  # Joint 5: Wrist 2
            54.0,  # Joint 6: Wrist 3
        ]
        self.joint_names = [
            "Joint 1 - Base",
            "Joint 2 - Shoulder",
            "Joint 3 - Elbow",
            "Joint 4 - Wrist 1",
            "Joint 5 - Wrist 2",
            "Joint 6 - Wrist 3",
        ]
        self.operating_mode = "NORMAL"
        self.heating_coefficient = 1.5
        self.cooling_coefficient = 0.08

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

        if self.robot_enabled and self.servo_enabled:
            if self.operating_mode == "NORMAL":
                robot_load = 0.5
            elif self.operating_mode == "HEAVY":
                robot_load = 0.9
            else:
                robot_load = 0.0
        else:
            robot_load = 0.0

        total_current = 1.0 + (4.1 * robot_load) if robot_load > 0 else 0.0

        base_vibration = 0.05 + (0.38 * robot_load)

        if self.operating_mode == "NORMAL" and 12 <= (t % 40) < 18:
            base_vibration = 0.30

        joint_demands = []
        for index, weight in enumerate(self.joint_current_weights):
            movement = 0.8 + (0.2 * math.sin((t * 0.22) + (index * 0.9)))
            joint_demands.append(weight * movement)

        demand_total = sum(joint_demands) or 1.0
        joints = []

        for index, joint_name in enumerate(self.joint_names):
            movement = 0.8 + (0.2 * math.sin((t * 0.22) + (index * 0.9)))
            joint_load = robot_load * movement

            joint_current = total_current * (joint_demands[index] / demand_total)

            torque_variation = 0.9 + (0.1 * math.sin((t * 0.17) + index))
            joint_torque = (
                self.joint_torque_ratings_nm[index] * joint_load * torque_variation
            )

            vibration_factor = 0.75 + (index * 0.1)
            joint_vibration = base_vibration * vibration_factor

            # Each joint heats and cools separately.
            heat_generated = 1.5 * joint_load
            heat_dissipated = 0.08 * (
                self.joint_temperatures[index] - self.ambient_temperature
            )
            self.joint_temperatures[index] += heat_generated - heat_dissipated
            self.joint_temperatures[index] = max(
                self.joint_temperatures[index], self.ambient_temperature
            )
            self.joint_temperatures[index] = min(self.joint_temperatures[index], 100.0)

            # Demo-only simulated health events.
            phase = t % 30
            health_metric = None

            if index == 2 and 12 <= phase < 7:
                health_state = "WARNING"
                health_metric = "vibration"
            elif index == 4 and 10 <= phase < 14 and joint_torque > 40.0:
                health_state = "CRITICAL"
                health_metric = "torque"
            else:
                health_state = "NORMAL"
                health_metric = None

            joints.append(
                {
                    "name": joint_name,
                    "state": (
                        "ON" if self.robot_enabled and self.servo_enabled else "OFF"
                    ),
                    "health_state": health_state,
                    "health_metric": health_metric,
                    "load": round(joint_load * 100.0, 1),
                    "temperature": round(self.joint_temperatures[index], 2),
                    "current": round(joint_current, 2),
                    "torqueNm": round(joint_torque, 2),
                    "vibration": round(joint_vibration, 3),
                }
            )

        robot_temperature = max(
            (joint["temperature"] for joint in joints),
            default=self.ambient_temperature,
        )
        # Demo estimate of whole-robot electrical input power; not a hardware measurement.
        load_factor = {"IDLE": 0.0, "NORMAL": 0.5, "HEAVY": 0.9}.get(
            self.operating_mode, 0.0
        )
        robot_power_w = (
            (80.0 + (420.0 * load_factor))
            if self.robot_enabled and self.servo_enabled
            else 0.0
        )
        robot_vibration = (
            math.sqrt(sum(joint["vibration"] ** 2 for joint in joints) / len(joints))
            if joints
            else 0.0
        )

        telemetry = {
            "robot_id": "robot_01",
            "load_mode": self.operating_mode,
            "state": "RUNNING" if self.robot_enabled else "STOPPED",
            "temperature": round(robot_temperature, 2),
            "robot_power_w": round(robot_power_w, 1),
            "vibration": round(robot_vibration, 3),
            "timestamp": t,
            "servo_state": "ON" if self.servo_enabled else "OFF",
            "joints": joints,
        }

        message = String()
        message.data = json.dumps(telemetry)
        self.publisher.publish(message)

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
