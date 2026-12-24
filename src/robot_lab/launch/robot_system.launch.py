from launch import LaunchDescription
from launch.actions import IncludeLaunchDescription
from launch_xml.launch_description_sources import XMLLaunchDescriptionSource
from launch_ros.actions import Node
from ament_index_python.packages import get_package_share_directory
import os


def generate_launch_description():

    rosbridge_launch = os.path.join(
        get_package_share_directory("rosbridge_server"),
        "launch",
        "rosbridge_websocket_launch.xml",
    )

    return LaunchDescription(
        [
            # Task simulator
            Node(
                package="robot_lab",
                executable="task_simulator",
                name="robot_task_simulator",
                output="screen",
            ),
            # Telemetry publisher
            Node(
                package="robot_lab",
                executable="telemetry_publisher",
                name="robot_telemetry_publisher",
                output="screen",
            ),
            # Telemetry monitor
            Node(
                package="robot_lab",
                executable="telemetry_monitor",
                name="robot_telemetry_monitor",
                output="screen",
            ),
            # Mission simulator
            Node(
                package="robot_lab",
                executable="mission_simulator",
                name="robot_mission_simulator",
                output="screen",
            ),
            # ROS bridge WebSocket server
            IncludeLaunchDescription(XMLLaunchDescriptionSource(rosbridge_launch)),
        ]
    )
