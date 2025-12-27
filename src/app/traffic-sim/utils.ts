import { Direction, Vehicle } from './types';
import * as THREE from 'three';

// Generate path points for vehicle movement along a lane
export function generateVehiclePath(direction: Direction, lane: number): THREE.Vector3[] {
    const points: THREE.Vector3[] = [];
    const laneOffset = (lane - 0.5) * 2; // -1, 1 for two lanes
    // Simulation area is approx 100x100 (ground is 100x100)
    // Roads start from -50 to +50 roughly
    const pathLength = 120; // Increased to ensure full cover

    // Starting offset - vehicles spawn at +/- 25, so we need path from before that
    // Let's cover from -60 to +60 to be safe

    switch (direction) {
        case 'north':
            // Starts at z = -25, moves +z
            // For full coverage: -60 to +60
            for (let i = 0; i <= pathLength; i++) {
                points.push(new THREE.Vector3(laneOffset, 0.5, -60 + i));
            }
            break;
        case 'south':
            // Starts at z = 25, moves -z
            // For full coverage: 60 down to -60
            for (let i = 0; i <= pathLength; i++) {
                points.push(new THREE.Vector3(-laneOffset, 0.5, 60 - i));
            }
            break;
        case 'east':
            // Starts x = -25, moves +x
            for (let i = 0; i <= pathLength; i++) {
                points.push(new THREE.Vector3(-60 + i, 0.5, laneOffset));
            }
            break;
        case 'west':
            // Starts x = 25, moves -x
            for (let i = 0; i <= pathLength; i++) {
                points.push(new THREE.Vector3(60 - i, 0.5, -laneOffset));
            }
            break;
    }

    return points;
}

// Calculate vehicle density for a lane
export function calculateDensity(vehicles: Vehicle[], direction: Direction): number {
    const laneVehicles = vehicles.filter(v => v.direction === direction);
    return Math.min(laneVehicles.length / 10, 1); // Normalize to 0-1
}

// Get vehicle color based on type
export function getVehicleColor(type: 'car' | 'ambulance'): string {
    if (type === 'ambulance') return '#ff3333';

    // Realistic car colors
    const carColors = [
        '#3b82f6', // Blue
        '#1e40af', // Dark Blue
        '#6b7280', // Gray
        '#1f2937', // Dark Gray
        '#dc2626', // Red
        '#059669', // Green
        '#ffffff', // White
        '#000000', // Black
        '#f59e0b', // Amber
        '#8b5cf6', // Purple
    ];

    return carColors[Math.floor(Math.random() * carColors.length)];
}

// Get traffic light color
export function getLightColor(state: 'red' | 'yellow' | 'green'): string {
    switch (state) {
        case 'red': return '#ff0000';
        case 'yellow': return '#ffff00';
        case 'green': return '#00ff00';
    }
}

// Calculate optimal green light duration based on density
export function calculateGreenDuration(density: number, aiMode: 'rule-based' | 'learning-based'): number {
    const baseDuration = 5000; // 5 seconds

    if (aiMode === 'rule-based') {
        // Simple threshold-based
        if (density > 0.7) return baseDuration * 1.5;
        if (density > 0.4) return baseDuration;
        return baseDuration * 0.7;
    } else {
        // Adaptive learning simulation
        return baseDuration * (0.5 + density * 1.5);
    }
}

// Check if vehicle should stop at light
export function shouldStopAtLight(
    vehicle: Vehicle,
    lightState: 'red' | 'yellow' | 'green',
    distanceToIntersection: number
): boolean {
    // Ambulances never stop
    if (vehicle.type === 'ambulance') return false;

    // Green light - go
    if (lightState === 'green') return false;

    // Red light - stop if close enough
    if (lightState === 'red' && distanceToIntersection < 12 && distanceToIntersection > 3) {
        return true;
    }

    // Yellow light - stop if close, otherwise try to pass
    if (lightState === 'yellow' && distanceToIntersection < 8 && distanceToIntersection > 3) {
        return true;
    }

    return false;
}

// Generate unique vehicle ID
export function generateVehicleId(): string {
    return `vehicle-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Get random direction
export function getRandomDirection(): Direction {
    const directions: Direction[] = ['north', 'south', 'east', 'west'];
    return directions[Math.floor(Math.random() * directions.length)];
}

// Calculate distance to intersection center
export function distanceToIntersection(position: [number, number, number]): number {
    return Math.sqrt(position[0] ** 2 + position[2] ** 2);
}
