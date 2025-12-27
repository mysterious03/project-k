export type VehicleType = 'car' | 'ambulance';
export type Direction = 'north' | 'south' | 'east' | 'west';
export type LightState = 'red' | 'yellow' | 'green';
export type AIMode = 'rule-based' | 'learning-based' | 'fixed-time';
export type CameraMode = 'top-down' | 'isometric' | 'follow';
export type AmbulanceStatus = 'none' | 'far' | 'approaching' | 'critical' | 'passed';
export type SignalPhaseType = 'green' | 'yellow' | 'all-red';

export interface Vehicle {
    id: string;
    type: VehicleType;
    direction: Direction;
    position: [number, number, number];
    speed: number;
    lane: number;
    color: string;
    waitTime: number;
    enteredQueueTime?: number; // Timestamp when vehicle stopped at red
    hasPassedIntersection?: boolean;
}

export interface TrafficLightState {
    direction: Direction;
    state: LightState;
    timer: number;
    duration: number;
}

export interface Lane {
    direction: Direction;
    vehicles: Vehicle[];
    density: number;
}

// New: Queue tracking per lane
export interface LaneQueue {
    direction: Direction;
    queueLength: number; // Number of vehicles in queue
    waitingVehicles: Vehicle[]; // Actual vehicles in queue
    averageWaitTime: number;
    maxWaitTime: number;
    totalWaitTime: number;
}

// New: Ambulance state tracking
export interface AmbulanceState {
    detected: boolean;
    direction: Direction | null;
    distance: number;
    status: AmbulanceStatus;
    detectedTime?: number;
    clearedTime?: number;
}

// New: Signal phase information
export interface SignalPhase {
    current: SignalPhaseType;
    activeDirections: Direction[];
    timeRemaining: number;
    nextPhase: 'NS' | 'EW' | null;
}

// New: AI decision explanation
export interface AIExplanation {
    timestamp: number;
    currentPhase: 'NS' | 'EW';
    reason: string;
    queueLengths: { [key in Direction]: number };
    waitTimes: { [key in Direction]: number };
    ambulanceStatus: string;
    selectedDuration: number;
    fairnessScore: number;
    utilizationRate: number;
}

export interface Metrics {
    averageWaitTime: number;
    throughput: number;
    ambulanceResponseTime: number;
    aiDecisions: number;
    totalVehicles: number;
    vehiclesProcessed: number;
    maxQueueLength: number;
    starvationEvents: number;
    greenTimeUtilization: number;
    totalDelay: number;
}

// New: Comparison metrics for AI vs Fixed
export interface ComparisonMetrics {
    aiMode: Metrics;
    fixedMode: Metrics;
    improvements: {
        waitTime: number; // percentage
        throughput: number;
        utilization: number;
    };
}

export interface Decision {
    timestamp: number;
    type: 'density-adjust' | 'ambulance-preempt' | 'normal-cycle' | 'fairness-override';
    description: string;
    affectedLanes: Direction[];
}

export interface SimulationState {
    vehicles: Vehicle[];
    lights: TrafficLightState[];
    metrics: Metrics;
    decisions: Decision[];
    aiMode: AIMode;
    cameraMode: CameraMode;
    trafficIntensity: number;
    ambulanceFrequency: number;
    isStoryMode: boolean;
    storyStep: number;
    queues: LaneQueue[];
    ambulanceState: AmbulanceState;
    signalPhase: SignalPhase;
    aiExplanation: AIExplanation | null;
}

