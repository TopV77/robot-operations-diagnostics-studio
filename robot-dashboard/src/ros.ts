import * as ROSLIB from 'roslib'

export const ros = new ROSLIB.Ros({
    url: 'ws://192.168.64.2:9090',
})

ros.on('connection', () => {
    console.log('Connected to ROS 2')
})

ros.on('error', (error) => {
    console.error('ROS connection error:', error)
})

ros.on('close', () => {
    console.log('ROS connection closed')
})

export const robotEnableService = new ROSLIB.Service({
    ros,
    name: '/robot/set_enabled',
    serviceType: 'example_interfaces/srv/SetBool',
})

export const servoEnableService = new ROSLIB.Service({
    ros,
    name: '/robot/set_servo_enabled',
    serviceType: 'example_interfaces/srv/SetBool',
})