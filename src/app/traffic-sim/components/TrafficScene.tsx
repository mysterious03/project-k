'use client';

import { useMemo } from 'react';
import Vehicle from './Vehicle';
import TrafficLight from './TrafficLight';
import CameraController from './CameraController';
import { Vehicle as VehicleType, TrafficLightState, CameraMode } from '../types';

interface TrafficSceneProps {
    vehicles: VehicleType[];
    lights: TrafficLightState[];
    cameraMode: CameraMode;
}

export default function TrafficScene({ vehicles, lights, cameraMode }: TrafficSceneProps) {
    const ambulance = useMemo(() => vehicles.find(v => v.type === 'ambulance') || null, [vehicles]);

    return (
        <>
            <CameraController mode={cameraMode} ambulance={ambulance} />

            {/* Lighting */}
            <ambientLight intensity={0.5} />
            <directionalLight
                position={[20, 40, 20]}
                intensity={1.2}
                castShadow
                shadow-mapSize-width={2048}
                shadow-mapSize-height={2048}
                shadow-camera-left={-50}
                shadow-camera-right={50}
                shadow-camera-top={50}
                shadow-camera-bottom={-50}
            />
            <hemisphereLight intensity={0.4} color="#ffffff" groundColor="#444444" />

            {/* Ground - Grass/terrain */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
                <planeGeometry args={[100, 100]} />
                <meshStandardMaterial color="#1a2a1a" />
            </mesh>

            {/* Roads */}
            {/* North-South road */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
                <planeGeometry args={[8, 100]} />
                <meshStandardMaterial color="#2a2a2a" roughness={0.9} />
            </mesh>

            {/* East-West road */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
                <planeGeometry args={[100, 8]} />
                <meshStandardMaterial color="#2a2a2a" roughness={0.9} />
            </mesh>

            {/* Lane markings - North-South center line */}
            {Array.from({ length: 20 }).map((_, i) => (
                <mesh key={`ns-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -45 + i * 5]}>
                    <planeGeometry args={[0.2, 2]} />
                    <meshBasicMaterial color="#ffff00" />
                </mesh>
            ))}

            {/* Lane markings - East-West center line */}
            {Array.from({ length: 20 }).map((_, i) => (
                <mesh key={`ew-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[-45 + i * 5, 0.02, 0]}>
                    <planeGeometry args={[2, 0.2]} />
                    <meshBasicMaterial color="#ffff00" />
                </mesh>
            ))}

            {/* Stop lines at intersection - North approach */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 8]}>
                <planeGeometry args={[8, 0.4]} />
                <meshBasicMaterial color="#ffffff" />
            </mesh>

            {/* Stop lines - South approach */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, -8]}>
                <planeGeometry args={[8, 0.4]} />
                <meshBasicMaterial color="#ffffff" />
            </mesh>

            {/* Stop lines - East approach */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8, 0.03, 0]}>
                <planeGeometry args={[0.4, 8]} />
                <meshBasicMaterial color="#ffffff" />
            </mesh>

            {/* Stop lines - West approach */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-8, 0.03, 0]}>
                <planeGeometry args={[0.4, 8]} />
                <meshBasicMaterial color="#ffffff" />
            </mesh>

            {/* Crosswalks - North side */}
            {Array.from({ length: 8 }).map((_, i) => (
                <mesh key={`crosswalk-n-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[-3.5 + i, 0.025, 9]}>
                    <planeGeometry args={[0.8, 0.4]} />
                    <meshBasicMaterial color="#ffffff" opacity={0.9} transparent />
                </mesh>
            ))}

            {/* Crosswalks - South side */}
            {Array.from({ length: 8 }).map((_, i) => (
                <mesh key={`crosswalk-s-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[-3.5 + i, 0.025, -9]}>
                    <planeGeometry args={[0.8, 0.4]} />
                    <meshBasicMaterial color="#ffffff" opacity={0.9} transparent />
                </mesh>
            ))}

            {/* Crosswalks - East side */}
            {Array.from({ length: 8 }).map((_, i) => (
                <mesh key={`crosswalk-e-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[9, 0.025, -3.5 + i]}>
                    <planeGeometry args={[0.4, 0.8]} />
                    <meshBasicMaterial color="#ffffff" opacity={0.9} transparent />
                </mesh>
            ))}

            {/* Crosswalks - West side */}
            {Array.from({ length: 8 }).map((_, i) => (
                <mesh key={`crosswalk-w-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[-9, 0.025, -3.5 + i]}>
                    <planeGeometry args={[0.4, 0.8]} />
                    <meshBasicMaterial color="#ffffff" opacity={0.9} transparent />
                </mesh>
            ))}

            {/* Intersection center marking */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                <ringGeometry args={[3, 4, 32]} />
                <meshBasicMaterial color="#ffffff" opacity={0.2} transparent />
            </mesh>

            {/* Traffic Lights - positioned at corners, NOT above roads */}
            <TrafficLight
                lightState={lights.find(l => l.direction === 'north') || lights[0]}
                position={[5, 0, 8]}
            />
            <TrafficLight
                lightState={lights.find(l => l.direction === 'south') || lights[1]}
                position={[-5, 0, -8]}
            />
            <TrafficLight
                lightState={lights.find(l => l.direction === 'east') || lights[2]}
                position={[8, 0, -5]}
            />
            <TrafficLight
                lightState={lights.find(l => l.direction === 'west') || lights[3]}
                position={[-8, 0, 5]}
            />

            {/* Vehicles */}
            {vehicles.map(vehicle => (
                <Vehicle key={vehicle.id} vehicle={vehicle} />
            ))}

            {/* Subtle grid helper for reference */}
            <gridHelper args={[100, 50, '#333333', '#222222']} position={[0, 0.001, 0]} />
        </>
    );
}
