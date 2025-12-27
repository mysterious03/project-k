'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import TrafficScene from './components/TrafficScene';
import ControlPanel from './components/ui/ControlPanel';
import MetricsDashboard from './components/ui/MetricsDashboard';
import DecisionFlow from './components/ui/DecisionFlow';
import ComparisonPanel from './components/ui/ComparisonPanel';
import AIExplanationPanel from './components/ui/AIExplanationPanel';
import StoryMode from './components/StoryMode';
import { useTrafficAI } from './hooks/useTrafficAI';
import { SimulationEngine } from './engine/SimulationEngine';
import { Vehicle, AIMode, CameraMode, Metrics } from './types';

export default function TrafficSimPage() {
    const [trafficIntensity, setTrafficIntensity] = useState(50);
    const [ambulanceFrequency, setAmbulanceFrequency] = useState(20);
    const [aiMode, setAiMode] = useState<AIMode>('learning-based');
    const [cameraMode, setCameraMode] = useState<CameraMode>('isometric');
    const [isStoryMode, setIsStoryMode] = useState(false);
    const [storyStep, setStoryStep] = useState(0);

    // Simulation state (updated at 10 Hz)
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [fixedModeMetrics, setFixedModeMetrics] = useState<Metrics>({
        averageWaitTime: 0,
        throughput: 0,
        ambulanceResponseTime: 0,
        aiDecisions: 0,
        totalVehicles: 0,
        vehiclesProcessed: 0,
        maxQueueLength: 0,
        starvationEvents: 0,
        greenTimeUtilization: 0,
        totalDelay: 0,
    });

    // Simulation engine (runs at 50 Hz internally)
    const engineRef = useRef<SimulationEngine | null>(null);

    // Initialize engine
    useEffect(() => {
        engineRef.current = new SimulationEngine();
        return () => {
            engineRef.current = null;
        };
    }, []);

    // Update engine configuration when settings change
    useEffect(() => {
        if (engineRef.current && !isStoryMode) {
            engineRef.current.setConfig(trafficIntensity, ambulanceFrequency, aiMode);
        }
    }, [trafficIntensity, ambulanceFrequency, aiMode, isStoryMode]);

    // Traffic AI hook (preserves existing logic)
    const { lights, decisions, metrics, queues, ambulanceState, signalPhase, aiExplanation } = useTrafficAI(vehicles, aiMode);

    // Update engine lights from AI hook
    useEffect(() => {
        if (engineRef.current) {
            engineRef.current.updateLights(lights);
        }
    }, [lights]);

    // Main simulation loop - throttled to 10 Hz for UI updates
    useEffect(() => {
        if (isStoryMode) return; // Pause during story mode

        const interval = setInterval(() => {
            if (engineRef.current) {
                const snapshot = engineRef.current.update(Date.now());
                setVehicles(snapshot.vehicles);

                // Track fixed-mode metrics separately for comparison
                if (aiMode === 'fixed-time') {
                    setFixedModeMetrics(snapshot.metrics);
                }
            }
        }, 100); // 10 Hz UI updates

        return () => clearInterval(interval);
    }, [isStoryMode, aiMode]);

    // Story Mode handlers
    const handleStartStory = useCallback(() => {
        setIsStoryMode(true);
        setStoryStep(0);
        // Story mode will control traffic intensity and AI mode
        setTrafficIntensity(30);
        setAiMode('rule-based');
    }, []);

    const handleCompleteStory = useCallback(() => {
        setIsStoryMode(false);
        setStoryStep(0);
        // Reset to normal mode
        setTrafficIntensity(50);
        setAiMode('learning-based');
    }, []);

    // Story mode progression
    useEffect(() => {
        if (!isStoryMode) return;

        const storySequence = [
            { step: 0, duration: 5000, intensity: 30, mode: 'rule-based' as AIMode },
            { step: 1, duration: 8000, intensity: 50, mode: 'learning-based' as AIMode },
            { step: 2, duration: 6000, intensity: 70, mode: 'learning-based' as AIMode },
            { step: 3, duration: 5000, intensity: 50, mode: 'fixed-time' as AIMode },
        ];

        const currentStory = storySequence[storyStep];
        if (!currentStory) {
            handleCompleteStory();
            return;
        }

        setTrafficIntensity(currentStory.intensity);
        setAiMode(currentStory.mode);

        const timer = setTimeout(() => {
            if (storyStep < storySequence.length - 1) {
                setStoryStep(prev => prev + 1);
            } else {
                handleCompleteStory();
            }
        }, currentStory.duration);

        return () => clearTimeout(timer);
    }, [isStoryMode, storyStep, handleCompleteStory]);

    return (
        <div className="h-screen w-full bg-black relative overflow-hidden">
            {/* 3D Canvas */}
            <Canvas
                shadows
                camera={{ position: [30, 30, 30], fov: 50 }}
                className="absolute inset-0"
            >
                <TrafficScene vehicles={vehicles} lights={lights} cameraMode={cameraMode} />
            </Canvas>

            {/* UI Overlay */}
            <ControlPanel
                trafficIntensity={trafficIntensity}
                setTrafficIntensity={setTrafficIntensity}
                ambulanceFrequency={ambulanceFrequency}
                setAmbulanceFrequency={setAmbulanceFrequency}
                aiMode={aiMode}
                setAiMode={setAiMode}
                cameraMode={cameraMode}
                setCameraMode={setCameraMode}
                onStartStory={handleStartStory}
                isStoryMode={isStoryMode}
            />

            <MetricsDashboard metrics={metrics} />
            <DecisionFlow decisions={decisions} />

            {/* Comparison Panel - shows AI vs Fixed metrics */}
            <ComparisonPanel
                aiMetrics={metrics}
                fixedMetrics={fixedModeMetrics}
                currentMode={aiMode}
            />

            <AIExplanationPanel explanation={aiExplanation} queues={queues} />

            {/* Story Mode Overlay */}
            <StoryMode
                isActive={isStoryMode}
                step={storyStep}
                onComplete={handleCompleteStory}
            />

            {/* Title Badge */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/80 backdrop-blur-xl border border-white/10 rounded-full px-6 py-3 shadow-2xl">
                <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-accent-teal via-accent-purple to-accent-cyan">
                    Traffic AI Simulation (3D)
                </h1>
            </div>

            {/* Performance indicator (debug) */}
            {engineRef.current && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/60 backdrop-blur-sm border border-white/10 rounded-lg px-3 py-1">
                    <div className="text-xs text-white/50">
                        Pool: {engineRef.current.getPoolStats().active} active / {engineRef.current.getPoolStats().pooled} pooled
                    </div>
                </div>
            )}
        </div>
    );
}
