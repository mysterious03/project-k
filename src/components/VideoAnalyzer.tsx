'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as tmImage from '@teachablemachine/image';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import { Upload, Play, Pause, AlertTriangle, CheckCircle, X, Activity, Zap, Clock, Camera, Wifi, Video, Monitor } from 'lucide-react';
import { useDetection } from '@/context/DetectionContext';
import { motion, AnimatePresence } from 'framer-motion';

interface PerformanceMetrics {
    fps: number;
    latency: number;
    totalFrames: number;
    modelLoadTime: number;
}

type SourceMode = 'video' | 'webcam' | 'esp32';

interface CameraDevice {
    deviceId: string;
    label: string;
}

export default function VideoAnalyzer() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const esp32ImgRef = useRef<HTMLImageElement>(null);
    const esp32CanvasRef = useRef<HTMLCanvasElement>(null);
    const requestRef = useRef<number | null>(null);
    const lastFrameTime = useRef<number>(0);
    const frameCount = useRef<number>(0);

    const [model, setModel] = useState<tmImage.CustomMobileNet | null>(null);
    const [objectDetectionModel, setObjectDetectionModel] = useState<cocoSsd.ObjectDetection | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [videoSrc, setVideoSrc] = useState<string | null>('/demo_video.mp4');
    const [predictions, setPredictions] = useState<{ className: string; probability: number }[]>([]);
    const [detectedObjects, setDetectedObjects] = useState<cocoSsd.DetectedObject[]>([]);
    const [isModelLoading, setIsModelLoading] = useState(true);
    const [modelError, setModelError] = useState<string | null>(null);
    const [showAccidentAlert, setShowAccidentAlert] = useState(false);
    const [accidentDetected, setAccidentDetected] = useState(false);
    const lastNotificationTime = useRef<number>(0);
    const [metrics, setMetrics] = useState<PerformanceMetrics>({
        fps: 0,
        latency: 0,
        totalFrames: 0,
        modelLoadTime: 0
    });

    // Camera source state
    const [sourceMode, setSourceMode] = useState<SourceMode>('video');
    const [availableCameras, setAvailableCameras] = useState<CameraDevice[]>([]);
    const [showCameraModal, setShowCameraModal] = useState(false);
    const [showEsp32Modal, setShowEsp32Modal] = useState(false);
    const [esp32Ip, setEsp32Ip] = useState('');
    const [esp32Connected, setEsp32Connected] = useState(false);
    const [esp32Error, setEsp32Error] = useState<string | null>(null);
    const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
    const [selectedCameraId, setSelectedCameraId] = useState<string>('');

    const { setHighConfidence, setCurrentDetection, setConfidenceLevel } = useDetection();

    // Load ML models
    useEffect(() => {
        const loadModels = async () => {
            const startTime = performance.now();
            try {
                const modelURL = '/my_model/model.json';
                const metadataURL = '/my_model/metadata.json';
                const loadedModel = await tmImage.load(modelURL, metadataURL);
                setModel(loadedModel);

                const cocoModel = await cocoSsd.load();
                setObjectDetectionModel(cocoModel);

                const loadTime = performance.now() - startTime;
                setMetrics(prev => ({ ...prev, modelLoadTime: loadTime }));
                setIsModelLoading(false);

                if (videoSrc && videoRef.current && sourceMode === 'video') {
                    setTimeout(() => {
                        if (videoRef.current && !videoRef.current.paused) {
                            setIsPlaying(true);
                        }
                    }, 500);
                }
            } catch (error) {
                console.error("Failed to load models:", error);
                setModelError("Failed to load ML models. Please check console for details.");
                setIsModelLoading(false);
            }
        };

        loadModels();
    }, []);

    // Get available cameras
    const getAvailableCameras = useCallback(async () => {
        try {
            // Request permission first
            await navigator.mediaDevices.getUserMedia({ video: true });
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoDevices = devices
                .filter(device => device.kind === 'videoinput')
                .map((device, index) => ({
                    deviceId: device.deviceId,
                    label: device.label || `Camera ${index + 1}`
                }));
            setAvailableCameras(videoDevices);
            return videoDevices;
        } catch (error) {
            console.error('Failed to get cameras:', error);
            setModelError('Camera access denied. Please allow camera permissions.');
            return [];
        }
    }, []);

    // Start webcam stream
    const startWebcam = useCallback(async (deviceId: string) => {
        try {
            // Stop any existing stream
            if (mediaStream) {
                mediaStream.getTracks().forEach(track => track.stop());
            }

            const constraints: MediaStreamConstraints = {
                video: {
                    deviceId: deviceId ? { exact: deviceId } : undefined,
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    frameRate: { ideal: 30 }
                }
            };

            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            setMediaStream(stream);

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.play();
                setIsPlaying(true);
            }

            setSourceMode('webcam');
            setShowCameraModal(false);
            setSelectedCameraId(deviceId);
        } catch (error) {
            console.error('Failed to start webcam:', error);
            setModelError('Failed to start webcam. Please check permissions.');
        }
    }, [mediaStream]);

    // Stop webcam
    const stopWebcam = useCallback(() => {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            setMediaStream(null);
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setIsPlaying(false);
    }, [mediaStream]);

    // Connect to ESP32-CAM
    const connectEsp32 = useCallback(async () => {
        if (!esp32Ip) {
            setEsp32Error('Please enter the ESP32-CAM IP address');
            return;
        }

        setEsp32Error(null);
        console.log('[ESP32] Connecting to:', esp32Ip);

        // Stop any webcam stream FIRST (it sets isPlaying=false)
        stopWebcam();

        // Set ESP32 state and isPlaying=true
        setEsp32Connected(true);
        setSourceMode('esp32');
        setShowEsp32Modal(false);
        setIsPlaying(true);  // This must come AFTER stopWebcam

        console.log('[ESP32] Connected! State set:', { esp32Connected: true, sourceMode: 'esp32', isPlaying: true });
    }, [esp32Ip, stopWebcam]);

    // Switch to video mode
    const switchToVideoMode = useCallback(() => {
        stopWebcam();
        setEsp32Connected(false);
        setSourceMode('video');
        if (videoRef.current && videoSrc) {
            videoRef.current.srcObject = null;
            videoRef.current.src = videoSrc;
            videoRef.current.load();
        }
    }, [stopWebcam, videoSrc]);

    // Handle video upload
    const handleVideoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const url = URL.createObjectURL(file);
            setVideoSrc(url);
            switchToVideoMode();
            setIsPlaying(true);

            setTimeout(() => {
                if (videoRef.current) {
                    videoRef.current.play().catch(err => console.log('Autoplay prevented:', err));
                }
            }, 100);
        }
    };

    // Draw bounding boxes
    const drawBoundingBoxes = (objects: cocoSsd.DetectedObject[], canvas: HTMLCanvasElement, sourceWidth: number, sourceHeight: number) => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = sourceWidth;
        canvas.height = sourceHeight;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        objects.forEach((obj) => {
            const [x, y, width, height] = obj.bbox;

            let color = '#00ff00';
            if (obj.class === 'person') color = '#ff00ff';
            else if (obj.class === 'car' || obj.class === 'truck' || obj.class === 'bus') color = '#00ffff';

            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, width, height);

            ctx.fillStyle = color;
            const label = `${obj.class} ${Math.round(obj.score * 100)}%`;
            const textWidth = ctx.measureText(label).width;
            ctx.fillRect(x, y - 25, textWidth + 10, 25);

            ctx.fillStyle = '#000000';
            ctx.font = 'bold 14px Arial';
            ctx.fillText(label, x + 5, y - 7);
        });
    };

    // Predict from video/webcam
    const predictFromVideo = async () => {
        if (model && objectDetectionModel && videoRef.current && !videoRef.current.paused && !videoRef.current.ended) {
            const predictionStartTime = performance.now();

            const [tmPrediction, cocoDetections] = await Promise.all([
                model.predict(videoRef.current),
                objectDetectionModel.detect(videoRef.current)
            ]);

            const predictionEndTime = performance.now();
            const latency = predictionEndTime - predictionStartTime;

            setPredictions(tmPrediction);
            setDetectedObjects(cocoDetections);

            if (canvasRef.current && videoRef.current) {
                drawBoundingBoxes(cocoDetections, canvasRef.current, videoRef.current.videoWidth, videoRef.current.videoHeight);
            }

            updateMetricsAndAlerts(tmPrediction, latency);
            requestRef.current = requestAnimationFrame(predictFromVideo);
        }
    };

    const predictFromEsp32 = async () => {
        console.log('[ESP32 ML] predictFromEsp32 called');

        if (!model || !objectDetectionModel || !esp32Connected || !isPlaying) {
            console.log('[ESP32 ML] Conditions not met, exiting');
            return;
        }

        const img = esp32ImgRef.current;
        const canvas = esp32CanvasRef.current;
        const ctx = canvas?.getContext('2d');

        if (!img || !canvas || !ctx) {
            console.log('[ESP32 ML] Elements not ready, retrying...');
            setTimeout(() => {
                if (esp32Connected && isPlaying) {
                    requestRef.current = requestAnimationFrame(predictFromEsp32);
                }
            }, 200);
            return;
        }

        // Wait for image to have valid dimensions
        if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
            console.log('[ESP32 ML] Image not loaded yet, waiting...');
            setTimeout(() => {
                if (esp32Connected && isPlaying) {
                    requestRef.current = requestAnimationFrame(predictFromEsp32);
                }
            }, 500);
            return;
        }

        try {
            const predictionStartTime = performance.now();
            console.log('[ESP32 ML] Capturing frame from stream, size:', img.naturalWidth, 'x', img.naturalHeight);

            // Draw the current frame from the MJPEG stream to canvas
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;

            // Try to draw the image - this may fail with CORS but let's try
            try {
                ctx.drawImage(img, 0, 0);
            } catch (drawError) {
                console.log('[ESP32 ML] Direct draw failed (CORS), using fallback...');
                // If direct draw fails, continue to next frame
                throw drawError;
            }

            // Run ML predictions on the canvas
            console.log('[ESP32 ML] Running ML predictions...');
            const [tmPrediction, cocoDetections] = await Promise.all([
                model.predict(canvas),
                objectDetectionModel.detect(canvas)
            ]);

            const predictionEndTime = performance.now();
            const latency = predictionEndTime - predictionStartTime;
            console.log('[ESP32 ML] Predictions complete in', latency.toFixed(0), 'ms');
            console.log('[ESP32 ML] TM Predictions:', tmPrediction.map(p => `${p.className}: ${(p.probability * 100).toFixed(1)}%`));
            console.log('[ESP32 ML] COCO Detections:', cocoDetections.length, 'objects');

            setPredictions(tmPrediction);
            setDetectedObjects(cocoDetections);

            // Draw bounding boxes on overlay canvas
            if (canvasRef.current) {
                drawBoundingBoxes(cocoDetections, canvasRef.current, img.naturalWidth, img.naturalHeight);
            }

            updateMetricsAndAlerts(tmPrediction, latency);

        } catch (error) {
            console.error('[ESP32 ML] Frame capture/prediction error:', error);
        }

        // Continue the ML loop
        if (esp32Connected && isPlaying) {
            setTimeout(() => {
                requestRef.current = requestAnimationFrame(predictFromEsp32);
            }, 150); // ~7 fps for ML processing
        }
    };

    // Update metrics and handle alerts
    const updateMetricsAndAlerts = (tmPrediction: { className: string; probability: number }[], latency: number) => {
        frameCount.current++;
        const currentTime = performance.now();
        if (currentTime - lastFrameTime.current >= 1000) {
            const fps = frameCount.current;
            setMetrics(prev => ({
                ...prev,
                fps,
                latency,
                totalFrames: prev.totalFrames + frameCount.current
            }));
            frameCount.current = 0;
            lastFrameTime.current = currentTime;
        }

        const accidentPrediction = tmPrediction.find(p =>
            p.className.toLowerCase().includes('accident')
        );

        if (accidentPrediction && accidentPrediction.probability > 0.7) {
            const now = Date.now();
            const timeSinceLastNotification = now - lastNotificationTime.current;
            const COOLDOWN_PERIOD = 4000;

            if (!showAccidentAlert && timeSinceLastNotification > COOLDOWN_PERIOD) {
                setShowAccidentAlert(true);
                lastNotificationTime.current = now;
                setTimeout(() => {
                    setShowAccidentAlert(false);
                }, 2500);
            }

            setAccidentDetected(true);
            setHighConfidence(true);
            setCurrentDetection('Accident');
            setConfidenceLevel(accidentPrediction.probability);
        } else {
            setAccidentDetected(false);
            const topPrediction = tmPrediction.reduce((prev, current) =>
                (prev.probability > current.probability) ? prev : current
            );
            if (topPrediction.probability > 0.7) {
                setHighConfidence(true);
                setCurrentDetection(topPrediction.className);
                setConfidenceLevel(topPrediction.probability);
            } else {
                setHighConfidence(false);
            }
        }
    };

    // Main prediction loop effect
    useEffect(() => {
        console.log('[ESP32 Debug] Effect triggered:', {
            isPlaying,
            modelLoaded: !!model,
            cocoLoaded: !!objectDetectionModel,
            sourceMode,
            esp32Connected
        });

        if (isPlaying && model && objectDetectionModel) {
            lastFrameTime.current = performance.now();

            if (sourceMode === 'esp32') {
                console.log('[ESP32 Debug] Starting ESP32 prediction loop...');
                // Start the ESP32 ML prediction loop
                const startEsp32Loop = async () => {
                    await predictFromEsp32();
                };
                startEsp32Loop();
            } else {
                console.log('[ESP32 Debug] Starting video/webcam prediction loop...');
                requestRef.current = requestAnimationFrame(predictFromVideo);
            }
        } else {
            console.log('[ESP32 Debug] Conditions not met, not starting loop');
            if (requestRef.current !== null) {
                cancelAnimationFrame(requestRef.current);
            }
        }
        return () => {
            if (requestRef.current !== null) cancelAnimationFrame(requestRef.current);
        };
    }, [isPlaying, model, objectDetectionModel, sourceMode, esp32Connected]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopWebcam();
        };
    }, []);

    const togglePlay = () => {
        if (sourceMode === 'esp32') {
            setIsPlaying(!isPlaying);
            return;
        }

        if (videoRef.current) {
            if (isPlaying) {
                videoRef.current.pause();
            } else {
                videoRef.current.play();
            }
            setIsPlaying(!isPlaying);
        }
    };

    // Open camera selection modal
    const openCameraModal = async () => {
        const cameras = await getAvailableCameras();
        if (cameras.length > 0) {
            setShowCameraModal(true);
        }
    };

    return (
        <>
            {/* Accident Alert Notification */}
            <AnimatePresence>
                {showAccidentAlert && (
                    <motion.div
                        initial={{ opacity: 0, y: -50, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -50, scale: 0.9 }}
                        className="fixed top-24 right-8 z-50 bg-red-500 text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-4 max-w-md"
                    >
                        <div className="flex items-center gap-3 flex-1">
                            <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center animate-pulse">
                                <AlertTriangle className="w-6 h-6" />
                            </div>
                            <div>
                                <h4 className="font-bold text-lg">⚠️ ACCIDENT DETECTED!</h4>
                                <p className="text-sm text-red-100">High confidence detection - Immediate response required</p>
                            </div>
                        </div>
                        <button
                            onClick={() => setShowAccidentAlert(false)}
                            className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Camera Selection Modal */}
            <AnimatePresence>
                {showCameraModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                        onClick={() => setShowCameraModal(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="glass-card rounded-2xl p-6 max-w-md w-full"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-bold flex items-center gap-2">
                                    <Camera className="w-6 h-6 text-accent-teal" />
                                    Select Camera
                                </h3>
                                <button
                                    onClick={() => setShowCameraModal(false)}
                                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="space-y-3">
                                {availableCameras.map((camera, index) => (
                                    <button
                                        key={camera.deviceId}
                                        onClick={() => startWebcam(camera.deviceId)}
                                        className={`w-full p-4 text-left rounded-xl border transition-all ${selectedCameraId === camera.deviceId
                                            ? 'border-accent-teal bg-accent-teal/20'
                                            : 'border-white/10 hover:border-accent-teal/50 hover:bg-white/5'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-lg bg-accent-teal/20 flex items-center justify-center">
                                                <Monitor className="w-5 h-5 text-accent-teal" />
                                            </div>
                                            <div>
                                                <div className="font-semibold">{camera.label}</div>
                                                <div className="text-xs text-text-secondary">Camera {index + 1}</div>
                                            </div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ESP32 Connection Modal */}
            <AnimatePresence>
                {showEsp32Modal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                        onClick={() => setShowEsp32Modal(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="glass-card rounded-2xl p-6 max-w-md w-full"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-bold flex items-center gap-2">
                                    <Wifi className="w-6 h-6 text-accent-purple" />
                                    Connect ESP32-CAM
                                </h3>
                                <button
                                    onClick={() => setShowEsp32Modal(false)}
                                    className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm text-text-secondary mb-2">
                                        ESP32-CAM IP Address
                                    </label>
                                    <input
                                        type="text"
                                        value={esp32Ip}
                                        onChange={(e) => setEsp32Ip(e.target.value)}
                                        placeholder="e.g., 192.168.1.42"
                                        className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:border-accent-purple focus:outline-none transition-colors"
                                    />
                                </div>

                                {esp32Error && (
                                    <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-500 text-sm">
                                        {esp32Error}
                                    </div>
                                )}

                                <div className="p-4 bg-white/5 rounded-xl text-sm text-text-secondary">
                                    <p className="mb-2">📡 Make sure:</p>
                                    <ul className="list-disc list-inside space-y-1">
                                        <li>ESP32-CAM is powered on</li>
                                        <li>Both devices are on the same WiFi network</li>
                                        <li>You can access <code className="text-accent-purple">http://IP/stream</code> in browser</li>
                                    </ul>
                                </div>

                                <button
                                    onClick={connectEsp32}
                                    className="w-full py-3 bg-accent-purple hover:bg-accent-purple/80 text-white font-bold rounded-xl transition-colors"
                                >
                                    Connect
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="glass-card rounded-2xl p-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Video Player with Canvas Overlay - Left Side (2 columns) */}
                    <div className="lg:col-span-2" >
                        <div className="relative bg-black/50 rounded-xl overflow-hidden aspect-video flex items-center justify-center">
                            {/* Video Source */}
                            {sourceMode !== 'esp32' && (
                                <>
                                    <video
                                        ref={videoRef}
                                        src={sourceMode === 'video' ? (videoSrc || undefined) : undefined}
                                        className="w-full h-full object-contain"
                                        loop={sourceMode === 'video'}
                                        muted
                                        playsInline
                                        autoPlay={sourceMode === 'video'}
                                        onPlay={() => setIsPlaying(true)}
                                        onPause={() => setIsPlaying(false)}
                                    />
                                    <canvas
                                        ref={canvasRef}
                                        className="absolute top-0 left-0 w-full h-full pointer-events-none"
                                    />
                                </>
                            )}

                            {/* ESP32 Stream - Live MJPEG feed with ML overlay */}
                            {sourceMode === 'esp32' && esp32Connected && (
                                <>
                                    {/* Loading indicator - shown until stream loads */}
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-10" id="esp32-loading">
                                        <div className="text-center">
                                            <div className="w-12 h-12 border-4 border-accent-purple border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                                            <p className="text-text-secondary">Connecting to ESP32-CAM live stream...</p>
                                            <p className="text-xs text-text-secondary mt-2">http://{esp32Ip}/stream</p>
                                        </div>
                                    </div>
                                    {/* Live MJPEG stream display */}
                                    <img
                                        ref={esp32ImgRef}
                                        src={`http://${esp32Ip}/stream`}
                                        alt="ESP32-CAM Live Stream"
                                        crossOrigin="anonymous"
                                        className="w-full h-full object-contain"
                                        onLoad={() => {
                                            // Hide loading indicator when stream loads
                                            const loading = document.getElementById('esp32-loading');
                                            if (loading) loading.style.display = 'none';
                                        }}
                                        onError={() => {
                                            setEsp32Error('Live stream failed. Check ESP32 connection.');
                                            setEsp32Connected(false);
                                        }}
                                    />
                                    {/* Overlay canvas for bounding boxes */}
                                    <canvas
                                        ref={canvasRef}
                                        className="absolute top-0 left-0 w-full h-full pointer-events-none"
                                    />
                                    {/* Hidden canvas for ML frame processing */}
                                    <canvas
                                        ref={esp32CanvasRef}
                                        className="hidden"
                                    />
                                </>
                            )}

                            {/* No source placeholder */}
                            {!videoSrc && sourceMode === 'video' && !esp32Connected && (
                                <div className="text-center p-8">
                                    <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <Upload className="w-8 h-8 text-text-secondary" />
                                    </div>
                                    <h3 className="text-xl font-bold mb-2">Upload Demo Video</h3>
                                    <p className="text-text-secondary mb-6">Upload a traffic video to analyze with ML models</p>
                                    <label className="bg-accent-teal hover:bg-accent-teal/80 text-black font-bold py-2 px-6 rounded-lg cursor-pointer transition-colors">
                                        Select Video
                                        <input type="file" accept="video/*" onChange={handleVideoUpload} className="hidden" />
                                    </label>
                                </div>
                            )}

                            {/* Source Mode Indicator */}
                            {(sourceMode === 'webcam' || sourceMode === 'esp32') && (
                                <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/70 backdrop-blur-sm px-3 py-2 rounded-lg">
                                    {sourceMode === 'webcam' ? (
                                        <>
                                            <Camera className="w-4 h-4 text-accent-teal" />
                                            <span className="text-sm font-medium">Webcam</span>
                                        </>
                                    ) : (
                                        <>
                                            <Wifi className="w-4 h-4 text-accent-purple" />
                                            <span className="text-sm font-medium">ESP32-CAM</span>
                                        </>
                                    )}
                                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                                </div>
                            )}

                            {/* Overlay Controls */}
                            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 flex-wrap">
                                <button
                                    onClick={togglePlay}
                                    className="bg-black/50 hover:bg-black/70 text-white p-3 rounded-full backdrop-blur-sm transition-colors"
                                >
                                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
                                </button>

                                <div className="flex items-center gap-2 flex-wrap">
                                    {/* Video File Button */}
                                    <label className="bg-black/50 hover:bg-black/70 text-white px-3 py-2 rounded-lg backdrop-blur-sm cursor-pointer text-sm transition-colors flex items-center gap-2">
                                        <Video className="w-4 h-4" />
                                        <span className="hidden sm:inline">Change Video</span>
                                        <input type="file" accept="video/*" onChange={handleVideoUpload} className="hidden" />
                                    </label>

                                    {/* Webcam Button */}
                                    <button
                                        onClick={openCameraModal}
                                        className={`bg-black/50 hover:bg-black/70 text-white px-3 py-2 rounded-lg backdrop-blur-sm text-sm transition-colors flex items-center gap-2 ${sourceMode === 'webcam' ? 'ring-2 ring-accent-teal' : ''
                                            }`}
                                    >
                                        <Camera className="w-4 h-4" />
                                        <span className="hidden sm:inline">Webcam</span>
                                    </button>

                                    {/* ESP32-CAM Button */}
                                    <button
                                        onClick={() => setShowEsp32Modal(true)}
                                        className={`bg-black/50 hover:bg-black/70 text-white px-3 py-2 rounded-lg backdrop-blur-sm text-sm transition-colors flex items-center gap-2 ${sourceMode === 'esp32' ? 'ring-2 ring-accent-purple' : ''
                                            }`}
                                    >
                                        <Wifi className="w-4 h-4" />
                                        <span className="hidden sm:inline">ESP32-CAM</span>
                                    </button>

                                    {/* Back to Video Button (when in camera mode) */}
                                    {(sourceMode === 'webcam' || sourceMode === 'esp32') && (
                                        <button
                                            onClick={switchToVideoMode}
                                            className="bg-red-500/50 hover:bg-red-500/70 text-white px-3 py-2 rounded-lg backdrop-blur-sm text-sm transition-colors flex items-center gap-2"
                                        >
                                            <X className="w-4 h-4" />
                                            <span className="hidden sm:inline">Stop</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Analysis Panel - Right Side (1 column) */}
                    <div className="space-y-6">
                        {/* Performance Metrics */}
                        <div className="glass-card rounded-xl p-4">
                            <h3 className="text-sm font-bold mb-3 flex items-center gap-2">
                                <Activity className="w-4 h-4 text-accent-teal" />
                                Performance Metrics
                            </h3>
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-text-secondary">FPS:</span>
                                    <span className="font-mono font-bold text-green-500">{metrics.fps}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-text-secondary">Latency:</span>
                                    <span className="font-mono font-bold text-yellow-500">{metrics.latency.toFixed(1)}ms</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-text-secondary">Total Frames:</span>
                                    <span className="font-mono font-bold text-blue-500">{metrics.totalFrames}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-text-secondary">Load Time:</span>
                                    <span className="font-mono font-bold text-purple-500">{(metrics.modelLoadTime / 1000).toFixed(2)}s</span>
                                </div>
                                <div className="flex justify-between pt-2 border-t border-white/10">
                                    <span className="text-text-secondary">Source:</span>
                                    <span className={`font-mono font-bold ${sourceMode === 'video' ? 'text-blue-400' :
                                        sourceMode === 'webcam' ? 'text-accent-teal' : 'text-accent-purple'
                                        }`}>
                                        {sourceMode === 'video' ? '📁 Video' :
                                            sourceMode === 'webcam' ? '📹 Webcam' : '📡 ESP32'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Classification Results */}
                        <div>
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-lg font-bold">Classification</h3>
                                {isModelLoading ? (
                                    <span className="text-yellow-500 text-sm animate-pulse">Loading...</span>
                                ) : modelError ? (
                                    <span className="text-red-500 text-sm flex items-center gap-2">
                                        <AlertTriangle className="w-4 h-4" />
                                    </span>
                                ) : (
                                    <span className="text-green-500 text-sm flex items-center gap-2">
                                        <CheckCircle className="w-4 h-4" /> Active
                                    </span>
                                )}
                            </div>

                            {/* Progress Bars */}
                            <div className="space-y-4">
                                {predictions.length > 0 ? (
                                    predictions.map((pred, idx) => {
                                        const isAccident = pred.className.toLowerCase().includes('accident');
                                        const isHighConf = pred.probability > 0.7;

                                        return (
                                            <div key={idx} className={isAccident && isHighConf ? 'animate-pulse' : ''}>
                                                <div className="flex justify-between text-sm mb-1">
                                                    <span className="capitalize font-medium">{pred.className}</span>
                                                    <span className={`font-mono ${isAccident && isHighConf ? 'text-red-500 font-bold' : ''}`}>
                                                        {(pred.probability * 100).toFixed(1)}%
                                                    </span>
                                                </div>
                                                <div className="w-full bg-white/10 rounded-full h-3 overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-300 ${isAccident && isHighConf
                                                            ? 'bg-red-500'
                                                            : pred.probability > 0.7
                                                                ? 'bg-green-500'
                                                                : 'bg-accent-teal'
                                                            }`}
                                                        style={{ width: `${pred.probability * 100}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <p className="text-text-secondary text-sm text-center py-4">
                                        {sourceMode === 'esp32' && !esp32Connected
                                            ? "Connect to ESP32-CAM"
                                            : isPlaying
                                                ? "Analyzing frames..."
                                                : "Play to start analysis"}
                                    </p>
                                )}
                            </div>
                        </div>

                        {modelError && (
                            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                                <p className="text-red-500 text-xs">{modelError}</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
