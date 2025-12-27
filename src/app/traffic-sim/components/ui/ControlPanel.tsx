'use client';

import { AIMode, CameraMode } from '../../types';

interface ControlPanelProps {
    trafficIntensity: number;
    setTrafficIntensity: (value: number) => void;
    ambulanceFrequency: number;
    setAmbulanceFrequency: (value: number) => void;
    aiMode: AIMode;
    setAiMode: (mode: AIMode) => void;
    cameraMode: CameraMode;
    setCameraMode: (mode: CameraMode) => void;
    onStartStory: () => void;
    isStoryMode: boolean;
}

export default function ControlPanel({
    trafficIntensity,
    setTrafficIntensity,
    ambulanceFrequency,
    setAmbulanceFrequency,
    aiMode,
    setAiMode,
    cameraMode,
    setCameraMode,
    onStartStory,
    isStoryMode,
}: ControlPanelProps) {
    return (
        <div className="absolute top-4 left-4 bg-black/90 backdrop-blur-xl border border-white/20 rounded-2xl p-6 w-72 shadow-2xl flex flex-col gap-6">
            <h2 className="text-lg font-bold text-white flex items-center gap-3 pb-2 border-b border-white/10">
                <span className="w-3 h-3 bg-accent-teal rounded-full animate-pulse shadow-[0_0_10px_#00ff9d]" />
                Control Panel
            </h2>

            {/* TRAFFIC SETTINGS GROUP */}
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-accent-teal uppercase tracking-widest">Traffic Settings</h3>
                    <div className="h-[1px] flex-1 bg-white/10 ml-3"></div>
                </div>

                {/* Traffic Intensity */}
                <div>
                    <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-medium text-white/80">Intensity</label>
                        <span className="text-xs font-bold text-accent-teal">{trafficIntensity}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={trafficIntensity}
                        onChange={(e) => setTrafficIntensity(Number(e.target.value))}
                        className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-accent-teal hover:bg-white/20 transition-colors"
                        disabled={isStoryMode}
                    />
                </div>

                {/* Ambulance Frequency */}
                <div>
                    <div className="flex justify-between items-center mb-2">
                        <label className="text-xs font-medium text-white/80">Ambulance Freq</label>
                        <span className="text-xs font-bold text-red-400">{ambulanceFrequency}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={ambulanceFrequency}
                        onChange={(e) => setAmbulanceFrequency(Number(e.target.value))}
                        className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer accent-red-500 hover:bg-white/20 transition-colors"
                        disabled={isStoryMode}
                    />
                </div>
            </div>

            {/* AI CONFIGURATION GROUP */}
            <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-accent-purple uppercase tracking-widest">AI Control Mode</h3>
                    <div className="h-[1px] flex-1 bg-white/10 ml-3"></div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-white/5 p-1 rounded-xl">
                    <button
                        onClick={() => setAiMode('rule-based')}
                        disabled={isStoryMode}
                        className={`py-2 px-1 rounded-lg text-[10px] font-bold uppercase transition-all ${aiMode === 'rule-based'
                            ? 'bg-accent-teal text-black shadow-lg shadow-accent-teal/20'
                            : 'text-white/50 hover:text-white hover:bg-white/10'
                            } ${isStoryMode ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        Rule-Based
                    </button>
                    <button
                        onClick={() => setAiMode('learning-based')}
                        disabled={isStoryMode}
                        className={`py-2 px-1 rounded-lg text-[10px] font-bold uppercase transition-all ${aiMode === 'learning-based'
                            ? 'bg-accent-purple text-white shadow-lg shadow-accent-purple/20'
                            : 'text-white/50 hover:text-white hover:bg-white/10'
                            } ${isStoryMode ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        Adaptive AI
                    </button>
                    <button
                        onClick={() => setAiMode('fixed-time')}
                        disabled={isStoryMode}
                        className={`py-2 px-1 rounded-lg text-[10px] font-bold uppercase transition-all ${aiMode === 'fixed-time'
                            ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/20'
                            : 'text-white/50 hover:text-white hover:bg-white/10'
                            } ${isStoryMode ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        Fixed
                    </button>
                </div>
            </div>

            {/* CAMERA VIEW GROUP */}
            <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-accent-cyan uppercase tracking-widest">Camera View</h3>
                    <div className="h-[1px] flex-1 bg-white/10 ml-3"></div>
                </div>
                <div className="grid grid-cols-3 gap-2 bg-white/5 p-1 rounded-xl">
                    {['top-down', 'isometric', 'follow'].map((mode) => (
                        <button
                            key={mode}
                            onClick={() => setCameraMode(mode as any)}
                            className={`py-2 px-2 rounded-lg text-[10px] font-bold uppercase transition-all ${cameraMode === mode
                                ? 'bg-accent-cyan text-black shadow-lg shadow-accent-cyan/20'
                                : 'text-white/50 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            {mode}
                        </button>
                    ))}
                </div>
            </div>

            {/* Story Mode Button */}
            <button
                onClick={onStartStory}
                disabled={isStoryMode}
                className="w-full py-4 px-4 bg-gradient-to-r from-accent-rose to-accent-orange text-white font-bold rounded-xl hover:scale-[1.02] active:scale-[0.98] hover:shadow-lg hover:shadow-accent-rose/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 border border-white/10"
            >
                {isStoryMode ? (
                    <>
                        <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                        Story Running...
                    </>
                ) : (
                    <>
                        <span className="text-lg">▶</span> Start Story Experience
                    </>
                )}
            </button>
        </div>
    );
}
