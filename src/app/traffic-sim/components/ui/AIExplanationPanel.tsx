'use client';

import { AIExplanation, LaneQueue } from '../../types';
import { useMemo } from 'react';

interface AIExplanationPanelProps {
    explanation: AIExplanation | null;
    queues: LaneQueue[];
}

export default function AIExplanationPanel({ explanation, queues }: AIExplanationPanelProps) {
    if (!explanation) return null;

    const maxQueueLength = useMemo(() => {
        return Math.max(...queues.map(q => q.queueLength), 1);
    }, [queues]);

    return (
        <div className="absolute bottom-4 left-4 bg-black/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4 w-80 shadow-2xl">
            <h2 className="text-base font-bold text-white mb-2 flex items-center gap-2">
                <span className="text-2xl">🧠</span>
                AI Decision Explanation
            </h2>

            {/* Ambulance Status */}
            {explanation.ambulanceStatus !== 'none' && (
                <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg">
                    <div className="text-xs text-red-300 mb-1">🚨 Emergency Status</div>
                    <div className="text-sm font-bold text-red-400">{explanation.ambulanceStatus}</div>
                </div>
            )}

            {/* Current Decision */}
            <div className="mb-4">
                <div className="text-xs text-white/50 mb-1">Current Decision</div>
                <div className="text-sm text-white leading-relaxed">{explanation.reason}</div>
            </div>

            {/* Queue Lengths */}
            <div className="mb-4">
                <div className="text-xs text-white/50 mb-2">Queue Lengths</div>
                <div className="space-y-2">
                    {queues.map(queue => {
                        const percentage = maxQueueLength > 0 ? (queue.queueLength / maxQueueLength) * 100 : 0;
                        const isActive = (
                            (explanation.currentPhase === 'NS' && (queue.direction === 'north' || queue.direction === 'south')) ||
                            (explanation.currentPhase === 'EW' && (queue.direction === 'east' || queue.direction === 'west'))
                        );

                        return (
                            <div key={queue.direction} className="space-y-1">
                                <div className="flex justify-between text-xs">
                                    <span className={`capitalize ${isActive ? 'text-green-400 font-semibold' : 'text-white/70'}`}>
                                        {queue.direction}
                                        {isActive && ' ✓'}
                                    </span>
                                    <span className="text-white/50">
                                        {queue.queueLength} vehicles ({queue.maxWaitTime.toFixed(0)}s wait)
                                    </span>
                                </div>
                                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-300 ${isActive
                                            ? 'bg-gradient-to-r from-green-500 to-emerald-400'
                                            : 'bg-gradient-to-r from-accent-teal to-accent-cyan'
                                            }`}
                                        style={{ width: `${percentage}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Green Duration */}
            <div className="mb-4 grid grid-cols-2 gap-3">
                <div className="bg-white/5 rounded-lg p-2 border border-white/10">
                    <div className="text-xs text-white/50 mb-1">Green Duration</div>
                    <div className="text-lg font-bold text-white">{(explanation.selectedDuration / 1000).toFixed(1)}s</div>
                </div>
                <div className="bg-white/5 rounded-lg p-2 border border-white/10">
                    <div className="text-xs text-white/50 mb-1">Utilization</div>
                    <div className="text-lg font-bold text-white">{explanation.utilizationRate}%</div>
                </div>
            </div>

            {/* Fairness Score */}
            <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-xs text-white/50">Fairness Score</span>
                    <span className="text-sm font-bold text-white">{explanation.fairnessScore}/100</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                    <div
                        className={`h-full transition-all duration-500 ${explanation.fairnessScore >= 80
                            ? 'bg-gradient-to-r from-green-500 to-emerald-400'
                            : explanation.fairnessScore >= 60
                                ? 'bg-gradient-to-r from-yellow-500 to-amber-400'
                                : 'bg-gradient-to-r from-red-500 to-orange-400'
                            }`}
                        style={{ width: `${explanation.fairnessScore}%` }}
                    />
                </div>
                <div className="text-xs text-white/50 mt-1">
                    {explanation.fairnessScore >= 80 && 'Excellent - All lanes served fairly'}
                    {explanation.fairnessScore >= 60 && explanation.fairnessScore < 80 && 'Good - Minor wait time variance'}
                    {explanation.fairnessScore < 60 && 'Needs improvement - Some lanes waiting long'}
                </div>
            </div>
        </div>
    );
}
