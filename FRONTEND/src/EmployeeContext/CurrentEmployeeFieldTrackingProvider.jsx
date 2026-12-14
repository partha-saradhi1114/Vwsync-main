import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { CurrentEmployeeFieldTrackingContext } from "./CurrentEmployeeFieldTrackingContext";
import { AuthContext } from "../context/AuthContext";
import { acquireSharedSocket } from "../utils/socketClient";
import {
  getFieldTrackingSetting,
  getMyActiveFieldTrip,
  postFieldTripLocation,
  startFieldTrip,
  stopFieldTrip,
  uploadBreakPhotoApi,
} from "../api";
import {
  GPS_POLL_STALE_MS,
  MIN_DISTANCE_INCREMENT_KM,
  STOP_MIN_SECONDS,
  STOP_RADIUS_KM,
  calculateDistanceKm,
  clearPendingPoints,
  enqueuePendingPoint,
  evaluateGpsReading,
  overwritePendingPoints,
  positionToPoint,
  readPendingPoints,
} from "../utils/fieldTrackingUtils";

const SOCKET_URL =
  import.meta.env.MODE === "production"
    ? import.meta.env.VITE_API_URL_PRODUCTION
    : import.meta.env.VITE_API_URL_DEVELOPMENT || "http://localhost:5000";

const SOCKET_ACK_TIMEOUT_MS = 5000;

const getStoredUser = () => {
  try {
    const raw = sessionStorage.getItem("hrmsUser");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const requestPosition = (options) =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });

const getCurrentPositionWithFallback = async () => {
  try {
    return await requestPosition({
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 12000,
    });
  } catch (err) {
    // Permission denied cannot be recovered by lowering accuracy
    if (err?.code === 1) throw err;
    return requestPosition({
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: 10000,
    });
  }
};

const fetchLocationName = async (lat, lng) => {
  try {
    if (window.google?.maps?.Geocoder) {
      try {
        const geocoder = new window.google.maps.Geocoder();
        const response = await geocoder.geocode({ location: { lat, lng } });
        if (response.results?.[0]) {
          return response.results[0].formatted_address;
        }
      } catch {
        // Fallback to BigDataCloud reverse geocode
      }
    }
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
    );
    const data = await res.json();
    const parts = [data.locality, data.city, data.principalSubdivision].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : "Unknown Location";
  } catch {
    return "Unknown Location";
  }
};

/**
 * Global field-tracking provider that keeps active GPS route recording alive
 * across all employee pages and survives transient socket/network drops.
 */
export const CurrentEmployeeFieldTrackingProvider = ({ children }) => {
  const auth = useContext(AuthContext);
  const currentUser = auth?.user || getStoredUser();
  const userId = currentUser?._id || null;
  const userRole = String(currentUser?.role || "").toLowerCase();
  const isEmployee = userRole === "employee";

  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const [googleMapsKey, setGoogleMapsKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [activeTrip, setActiveTrip] = useState(null);
  const [points, setPoints] = useState([]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [stoppedSeconds, setStoppedSeconds] = useState(0);
  const [stops, setStops] = useState([]);
  const [isBreakActive, setIsBreakActive] = useState(false);
  const [activeBreak, setActiveBreak] = useState(null);
  const [breaks, setBreaks] = useState([]);
  const [tripPhotos, setTripPhotos] = useState([]);
  const [breakDescription, setBreakDescription] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [gpsAccuracyM, setGpsAccuracyM] = useState(null);

  const socketRef = useRef(null);
  const locationWatchRef = useRef(null);
  const wakeLockRef = useRef(null);
  const activeTripIdRef = useRef(null);
  const lastPointRef = useRef(null);
  const startTimeRef = useRef(null);
  const distanceRef = useRef(0);
  const stopCandidateRef = useRef(null);
  const stoppedSecondsRef = useRef(0);
  const stopsRef = useRef([]);
  const breaksRef = useRef([]);
  const tripPhotosRef = useRef([]);
  const isBreakActiveRef = useRef(false);
  const lastRecordTimeRef = useRef(0);
  const lastWatchCallbackAtRef = useRef(0);
  const isFlushingQueueRef = useRef(false);
  const isHandlingPositionRef = useRef(false);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    try {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        "wakeLock" in navigator &&
        !wakeLockRef.current
      ) {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
        wakeLockRef.current.addEventListener?.("release", () => {
          wakeLockRef.current = null;
        });
      }
    } catch {
      // Optional wake lock may be blocked by browser power-saving policy
    }
  }, []);

  const stopLocationWatch = useCallback(() => {
    if (locationWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(locationWatchRef.current);
      locationWatchRef.current = null;
    }
  }, []);

  const getLiveStoppedSeconds = useCallback((now = Date.now()) => {
    let total = stoppedSecondsRef.current;
    if (isBreakActiveRef.current) {
      return total;
    }
    const candidate = stopCandidateRef.current;
    if (!candidate) return total;

    const idleSeconds = Math.floor((now - candidate.startedAt) / 1000);
    if (idleSeconds >= STOP_MIN_SECONDS) {
      total += idleSeconds - STOP_MIN_SECONDS;
    }
    return total;
  }, []);

  const syncStopMarker = useCallback((now = Date.now()) => {
    if (isBreakActiveRef.current) return;
    const candidate = stopCandidateRef.current;
    if (!candidate) return;

    const idleSeconds = Math.floor((now - candidate.startedAt) / 1000);
    if (idleSeconds < STOP_MIN_SECONDS) return;

    const stopData = {
      latitude: candidate.point.latitude,
      longitude: candidate.point.longitude,
      stoppedAt: new Date(candidate.startedAt).toISOString(),
      durationSeconds: idleSeconds - STOP_MIN_SECONDS,
      isActive: true,
    };

    if (!candidate.recorded) {
      stopsRef.current = [...stopsRef.current, stopData];
      candidate.recorded = true;
    } else {
      const updatedStops = [...stopsRef.current];
      updatedStops[updatedStops.length - 1] = stopData;
      stopsRef.current = updatedStops;
    }
    setStops([...stopsRef.current]);
  }, []);

  const finalizeStop = useCallback((endedAt = Date.now()) => {
    const candidate = stopCandidateRef.current;
    if (!candidate) return;

    const idleSeconds = Math.floor((endedAt - candidate.startedAt) / 1000);
    if (idleSeconds >= STOP_MIN_SECONDS) {
      const stopData = {
        latitude: candidate.point.latitude,
        longitude: candidate.point.longitude,
        stoppedAt: new Date(candidate.startedAt).toISOString(),
        durationSeconds: idleSeconds - STOP_MIN_SECONDS,
        isActive: false,
      };

      if (!candidate.recorded) {
        stopsRef.current = [...stopsRef.current, stopData];
      } else {
        const updatedStops = [...stopsRef.current];
        updatedStops[updatedStops.length - 1] = stopData;
        stopsRef.current = updatedStops;
      }
      setStops([...stopsRef.current]);
      stoppedSecondsRef.current += idleSeconds - STOP_MIN_SECONDS;
    }

    stopCandidateRef.current = null;
  }, []);

  const trackStopCandidate = useCallback(
    (point) => {
      if (isBreakActiveRef.current) return;
      const recordedAt = new Date(point.recordedAt).getTime();
      const pointTime = Number.isFinite(recordedAt) ? recordedAt : Date.now();

      const candidate = stopCandidateRef.current;
      if (!candidate) {
        stopCandidateRef.current = { point, startedAt: pointTime };
        return;
      }

      const distanceFromCandidate = calculateDistanceKm(candidate.point, point);
      if (distanceFromCandidate >= STOP_RADIUS_KM) {
        finalizeStop(pointTime);
        stopCandidateRef.current = { point, startedAt: pointTime };
      }

      setStoppedSeconds(getLiveStoppedSeconds(pointTime));
    },
    [finalizeStop, getLiveStoppedSeconds],
  );

  const handleTrackingDisabled = useCallback(() => {
    setTrackingEnabled(false);
    setError("Admin turned off live tracking. Location posting has stopped.");
    stopLocationWatch();
    releaseWakeLock();
    setIsTracking(false);
    activeTripIdRef.current = null;
  }, [releaseWakeLock, stopLocationWatch]);

  const flushPendingQueue = useCallback(
    async (tripId) => {
      if (!tripId || isFlushingQueueRef.current) return;
      const pending = readPendingPoints(tripId);
      if (pending.length === 0) {
        setPendingSyncCount(0);
        return;
      }

      isFlushingQueueRef.current = true;
      try {
        let remaining = [...pending];
        while (remaining.length > 0) {
          const item = remaining[0];
          await postFieldTripLocation(tripId, item);
          remaining = remaining.slice(1);
          overwritePendingPoints(tripId, remaining);
          setPendingSyncCount(remaining.length);
          setLastSyncAt(new Date().toISOString());
        }
      } catch (err) {
        if (err?.response?.data?.trackingDisabled) {
          clearPendingPoints(tripId);
          setPendingSyncCount(0);
          handleTrackingDisabled();
        }
      } finally {
        isFlushingQueueRef.current = false;
      }
    },
    [handleTrackingDisabled],
  );

  const emitLocationOverSocket = useCallback(
    (payload) =>
      new Promise((resolve, reject) => {
        const socket = socketRef.current;
        if (!socket?.connected) {
          reject(new Error("Socket not connected"));
          return;
        }

        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error("Socket ack timeout"));
          }
        }, SOCKET_ACK_TIMEOUT_MS);

        if (userId) {
          socket.emit("authenticate", userId);
        }

        socket.emit("fieldTracking:postLocation", payload, (ack) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!ack?.ok) {
            const err = new Error(ack?.message || "Failed to send location.");
            err.trackingDisabled = Boolean(ack?.trackingDisabled);
            reject(err);
            return;
          }
          resolve(ack);
        });
      }),
    [userId],
  );

  const sendLocationUpdate = useCallback(
    async (tripId, point, currentBreaks = breaksRef.current, { allowQueue = true } = {}) => {
      const restPayload = {
        ...point,
        distanceKm: distanceRef.current,
        stoppedSeconds: getLiveStoppedSeconds(),
        stops: stopsRef.current,
        breaks: currentBreaks,
        photos: tripPhotosRef.current,
      };

      const socketPayload = {
        tripId,
        point,
        distanceKm: restPayload.distanceKm,
        stoppedSeconds: restPayload.stoppedSeconds,
        stops: restPayload.stops,
        breaks: restPayload.breaks,
        photos: restPayload.photos,
      };

      try {
        const ack = await emitLocationOverSocket(socketPayload);
        setLastSyncAt(new Date().toISOString());
        setError("");
        flushPendingQueue(tripId);
        return ack;
      } catch (socketErr) {
        if (socketErr?.trackingDisabled) {
          handleTrackingDisabled();
          throw socketErr;
        }
      }

      try {
        const result = await postFieldTripLocation(tripId, restPayload);
        setLastSyncAt(new Date().toISOString());
        setError("");
        flushPendingQueue(tripId);
        return result;
      } catch (restErr) {
        if (restErr?.response?.data?.trackingDisabled) {
          handleTrackingDisabled();
          throw restErr;
        }
        if (allowQueue) {
          const queued = enqueuePendingPoint(tripId, restPayload);
          setPendingSyncCount(queued.length);
        }
        throw restErr;
      }
    },
    [emitLocationOverSocket, flushPendingQueue, getLiveStoppedSeconds, handleTrackingDisabled],
  );

  const processIncomingPosition = useCallback(
    async (position, { forceImmediate = false } = {}) => {
      const tripId = activeTripIdRef.current;
      if (!tripId || isHandlingPositionRef.current) return;

      lastWatchCallbackAtRef.current = Date.now();
      const point = positionToPoint(position);
      if (Number.isFinite(Number(point.accuracy))) {
        setGpsAccuracyM(Math.round(Number(point.accuracy)));
      }

      const evaluation = evaluateGpsReading(point, lastPointRef.current, {
        nowMs: Date.now(),
        lastRecordedMs: lastRecordTimeRef.current,
        forceImmediate,
      });

      if (!evaluation.accept) {
        return;
      }

      isHandlingPositionRef.current = true;
      lastRecordTimeRef.current = Date.now();

      try {
        const moved = evaluation.movedKm;
        trackStopCandidate(point);
        setPoints((prev) => [...prev, point]);

        if (!lastPointRef.current || moved >= MIN_DISTANCE_INCREMENT_KM) {
          distanceRef.current += moved;
          setDistanceKm(distanceRef.current);
          lastPointRef.current = point;
        }

        await sendLocationUpdate(tripId, point);
      } catch (err) {
        console.error("Failed to handle field location update:", err);
        if (!err?.trackingDisabled && !err?.response?.data?.trackingDisabled) {
          setError("Network slow — location buffered locally and will sync automatically.");
        }
      } finally {
        isHandlingPositionRef.current = false;
      }
    },
    [sendLocationUpdate, trackStopCandidate],
  );

  const startLocationBroadcast = useCallback(
    (tripId) => {
      if (!navigator.geolocation) {
        setError("Geolocation is not supported on this device.");
        return;
      }

      activeTripIdRef.current = tripId;
      stopLocationWatch();
      lastWatchCallbackAtRef.current = Date.now();
      acquireWakeLock();

      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          processIncomingPosition(position);
        },
        (err) => {
          console.warn("Field location watch warning:", err?.message || err);
          if (err?.code === 1) {
            setError("Location permission denied. Enable GPS access to continue tracking.");
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        },
      );
      locationWatchRef.current = watchId;
    },
    [acquireWakeLock, processIncomingPosition, stopLocationWatch],
  );

  const loadState = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      if (!isEmployee) {
        const setting = await getFieldTrackingSetting();
        setTrackingEnabled(Boolean(setting?.enabled));
        if (setting?.googleMapsKey) setGoogleMapsKey(setting.googleMapsKey);
        return;
      }

      const [setting, active] = await Promise.all([
        getFieldTrackingSetting(),
        getMyActiveFieldTrip(),
      ]);

      setTrackingEnabled(Boolean(setting.enabled));
      if (setting.googleMapsKey) {
        setGoogleMapsKey(setting.googleMapsKey);
      }

      if (active.trip) {
        const trip = active.trip;
        setActiveTrip(trip);
        setPoints(trip.path || []);
        distanceRef.current = Number(trip.distanceKm) || 0;
        setDistanceKm(distanceRef.current);
        stopsRef.current = trip.stops || [];
        setStops(stopsRef.current);
        breaksRef.current = trip.breaks || [];
        setBreaks(breaksRef.current);
        tripPhotosRef.current = trip.photos || [];
        setTripPhotos(tripPhotosRef.current);
        stoppedSecondsRef.current = Number(trip.stoppedSeconds) || 0;
        setStoppedSeconds(stoppedSecondsRef.current);
        lastPointRef.current = trip.path?.[trip.path.length - 1] || null;
        startTimeRef.current = trip.startedAt ? new Date(trip.startedAt).getTime() : Date.now();
        setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startTimeRef.current) / 1000)));
        lastRecordTimeRef.current = 0;

        const openBreak = breaksRef.current.find((b) => b && !b.endedAt) || null;
        if (openBreak) {
          setActiveBreak(openBreak);
          setIsBreakActive(true);
          isBreakActiveRef.current = true;
          setBreakDescription(openBreak.description || "");
        } else {
          setActiveBreak(null);
          setIsBreakActive(false);
          isBreakActiveRef.current = false;
        }

        setPendingSyncCount(readPendingPoints(trip._id).length);

        if (setting.enabled) {
          setIsTracking(true);
          startLocationBroadcast(trip._id);
          flushPendingQueue(trip._id);
          getCurrentPositionWithFallback()
            .then((pos) => processIncomingPosition(pos, { forceImmediate: true }))
            .catch(() => {});
        }
      } else {
        setActiveTrip(null);
        setIsTracking(false);
        activeTripIdRef.current = null;
        stopLocationWatch();
        releaseWakeLock();
      }
    } catch (err) {
      console.error("Failed to load field work state:", err);
      setError(err.response?.data?.message || "Unable to load field work.");
    } finally {
      setLoading(false);
    }
  }, [flushPendingQueue, isEmployee, processIncomingPosition, releaseWakeLock, startLocationBroadcast, stopLocationWatch]);

  useEffect(() => {
    if (!userId || !isEmployee) return undefined;

    const { socket, release } = acquireSharedSocket(SOCKET_URL, {
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    const handleConnect = () => {
      socket.emit("authenticate", userId);
      if (activeTripIdRef.current) {
        flushPendingQueue(activeTripIdRef.current);
      }
    };

    socket.on("connect", handleConnect);
    if (socket.connected) handleConnect();

    return () => {
      stopLocationWatch();
      releaseWakeLock();
      socket.off("connect", handleConnect);
      release();
      socketRef.current = null;
    };
  }, [flushPendingQueue, isEmployee, releaseWakeLock, stopLocationWatch, userId]);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }
    loadState();
  }, [loadState, userId]);

  useEffect(() => {
    if (!isTracking || !startTimeRef.current) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      setElapsedSeconds(Math.floor((now - startTimeRef.current) / 1000));
      if (!isBreakActiveRef.current) {
        setStoppedSeconds(getLiveStoppedSeconds(now));
        syncStopMarker(now);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [getLiveStoppedSeconds, isTracking, syncStopMarker]);

  useEffect(() => {
    if (!isTracking || !isEmployee) return undefined;

    const syncImmediately = async () => {
      const tripId = activeTripIdRef.current;
      if (!tripId) return;
      acquireWakeLock();
      try {
        const position = await getCurrentPositionWithFallback();
        await processIncomingPosition(position, { forceImmediate: true });
      } catch {
        // Ignore transient GPS timeouts on wake/focus
      }
      flushPendingQueue(tripId);
    };

    const watchdogTimer = setInterval(() => {
      const tripId = activeTripIdRef.current;
      if (!tripId) return;
      const sinceLastWatch = Date.now() - lastWatchCallbackAtRef.current;
      if (sinceLastWatch >= GPS_POLL_STALE_MS) {
        startLocationBroadcast(tripId);
        syncImmediately();
      }
    }, GPS_POLL_STALE_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncImmediately();
      }
    };

    const handleOnline = () => {
      if (activeTripIdRef.current) {
        flushPendingQueue(activeTripIdRef.current);
        syncImmediately();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", syncImmediately);
    window.addEventListener("online", handleOnline);

    return () => {
      clearInterval(watchdogTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", syncImmediately);
      window.removeEventListener("online", handleOnline);
    };
  }, [acquireWakeLock, flushPendingQueue, isEmployee, isTracking, processIncomingPosition, startLocationBroadcast]);

  const handleStartTrip = useCallback(async () => {
    try {
      setStarting(true);
      setError("");
      const position = await getCurrentPositionWithFallback();
      const firstPoint = positionToPoint(position);
      const result = await startFieldTrip(firstPoint);
      const trip = result.trip;

      setActiveTrip(trip);
      setPoints(trip.path || [firstPoint]);
      distanceRef.current = Number(trip.distanceKm) || 0;
      setDistanceKm(distanceRef.current);
      stopsRef.current = trip.stops || [];
      setStops(stopsRef.current);
      breaksRef.current = trip.breaks || [];
      setBreaks(breaksRef.current);
      tripPhotosRef.current = trip.photos || [];
      setTripPhotos(tripPhotosRef.current);
      setActiveBreak(null);
      setIsBreakActive(false);
      isBreakActiveRef.current = false;
      stoppedSecondsRef.current = Number(trip.stoppedSeconds) || 0;
      setStoppedSeconds(stoppedSecondsRef.current);
      stopCandidateRef.current = { point: firstPoint, startedAt: Date.now() };
      lastPointRef.current = trip.path?.[trip.path.length - 1] || firstPoint;
      startTimeRef.current = trip.startedAt ? new Date(trip.startedAt).getTime() : Date.now();
      setElapsedSeconds(0);
      setIsTracking(true);
      lastRecordTimeRef.current = Date.now();
      setLastSyncAt(new Date().toISOString());
      if (Number.isFinite(Number(firstPoint.accuracy))) {
        setGpsAccuracyM(Math.round(Number(firstPoint.accuracy)));
      }
      startLocationBroadcast(trip._id);
    } catch (err) {
      console.error("Failed to start field trip:", err);
      setError(err.response?.data?.message || err.message || "Unable to start field work.");
    } finally {
      setStarting(false);
    }
  }, [startLocationBroadcast]);

  const handleStopTrip = useCallback(async () => {
    if (!activeTrip?._id) return;
    const tripId = activeTrip._id;
    try {
      setStopping(true);
      setError("");
      stopLocationWatch();
      releaseWakeLock();
      await flushPendingQueue(tripId);
      finalizeStop(Date.now());
      const result = await stopFieldTrip(tripId, {
        distanceKm: distanceRef.current,
        stoppedSeconds: stoppedSecondsRef.current,
        stops: stopsRef.current,
        breaks: breaksRef.current,
        photos: tripPhotosRef.current,
      });
      clearPendingPoints(tripId);
      setPendingSyncCount(0);
      activeTripIdRef.current = null;
      setActiveTrip(result.trip);
      setStops(result.trip?.stops || stopsRef.current);
      setBreaks(result.trip?.breaks || breaksRef.current);
      setTripPhotos(result.trip?.photos || tripPhotosRef.current);
      setIsTracking(false);
      setIsBreakActive(false);
      isBreakActiveRef.current = false;
      setActiveBreak(null);
      setBreakDescription("");
    } catch (err) {
      console.error("Failed to stop field trip:", err);
      setError(err.response?.data?.message || "Unable to stop field work.");
    } finally {
      setStopping(false);
    }
  }, [activeTrip, finalizeStop, flushPendingQueue, releaseWakeLock, stopLocationWatch]);

  const startBreak = useCallback(async () => {
    if (!activeTrip?._id) return;
    try {
      let pt = null;
      try {
        const position = await getCurrentPositionWithFallback();
        pt = positionToPoint(position);
      } catch {
        pt = lastPointRef.current || (points.length > 0 ? points[points.length - 1] : null);
      }

      if (!pt) {
        throw new Error("Unable to capture location coordinates. Please try again.");
      }

      finalizeStop(Date.now());
      setBreakDescription("");

      const locName = await fetchLocationName(pt.latitude, pt.longitude);
      const breakData = {
        latitude: pt.latitude,
        longitude: pt.longitude,
        startedAt: new Date().toISOString(),
        endedAt: null,
        durationSeconds: 0,
        photoUrl: null,
        description: "",
        locationName: locName,
      };

      setActiveBreak(breakData);
      setIsBreakActive(true);
      isBreakActiveRef.current = true;

      const updatedBreaks = [...breaksRef.current, breakData];
      breaksRef.current = updatedBreaks;
      setBreaks(updatedBreaks);

      await sendLocationUpdate(activeTrip._id, pt, updatedBreaks);
      alert("Break started at " + locName + "!");
    } catch (err) {
      console.error("Failed to start break:", err);
      alert(err.message || "Unable to start break.");
    }
  }, [activeTrip, finalizeStop, points, sendLocationUpdate]);

  const endBreak = useCallback(async () => {
    if (!activeBreak || !activeTrip?._id) return;
    try {
      const endedAt = new Date();
      const durationSeconds = Math.max(
        0,
        Math.floor((endedAt.getTime() - new Date(activeBreak.startedAt).getTime()) / 1000),
      );

      const updatedBreaks = [...breaksRef.current];
      if (updatedBreaks.length > 0) {
        updatedBreaks[updatedBreaks.length - 1] = {
          ...updatedBreaks[updatedBreaks.length - 1],
          endedAt: endedAt.toISOString(),
          durationSeconds,
          description: activeBreak.description,
          photoUrl: activeBreak.photoUrl,
        };
      }

      breaksRef.current = updatedBreaks;
      setBreaks(updatedBreaks);
      setActiveBreak(null);
      setIsBreakActive(false);
      isBreakActiveRef.current = false;

      let pt = null;
      try {
        const position = await getCurrentPositionWithFallback();
        pt = positionToPoint(position);
      } catch {
        pt = lastPointRef.current || (points.length > 0 ? points[points.length - 1] : null);
      }

      if (pt) {
        await sendLocationUpdate(activeTrip._id, pt, updatedBreaks);
      }
      setBreakDescription("");
      alert("Break ended!");
    } catch (err) {
      console.error("Failed to end break:", err);
      alert("Break ended, but failed to sync final coordinates.");
    }
  }, [activeBreak, activeTrip, points, sendLocationUpdate]);

  const handlePhotoUpload = useCallback(
    async (event) => {
      const file = event.target.files[0];
      if (!file || !activeTrip?._id || !activeBreak) return;

      try {
        setUploadingPhoto(true);
        const formData = new FormData();
        formData.append("image", file);

        const response = await uploadBreakPhotoApi(activeTrip._id, formData);
        if (response?.success && response?.url) {
          const updatedBreak = { ...activeBreak, photoUrl: response.url };
          setActiveBreak(updatedBreak);
          alert("Break photo uploaded successfully!");
        }
      } catch (err) {
        console.error("Failed to upload break photo:", err);
        alert("Failed to upload break photo. Please try again.");
      } finally {
        setUploadingPhoto(false);
      }
    },
    [activeBreak, activeTrip],
  );

  const handleTripPhotoUpload = useCallback(
    async (event) => {
      const file = event.target.files[0];
      if (!file || !activeTrip?._id) return;

      try {
        setUploadingPhoto(true);
        const formData = new FormData();
        formData.append("image", file);

        const response = await uploadBreakPhotoApi(activeTrip._id, formData);
        if (response?.success && response?.url) {
          const newPhotos = [...tripPhotosRef.current, response.url];
          tripPhotosRef.current = newPhotos;
          setTripPhotos(newPhotos);
          alert("Trip photo uploaded successfully!");

          try {
            const position = await getCurrentPositionWithFallback();
            const pt = positionToPoint(position);
            await sendLocationUpdate(activeTrip._id, pt);
          } catch {
            // Photo already uploaded; next GPS ping will sync
          }
        }
      } catch (err) {
        console.error("Failed to upload trip photo:", err);
        alert("Failed to upload trip photo. Please try again.");
      } finally {
        setUploadingPhoto(false);
      }
    },
    [activeTrip, sendLocationUpdate],
  );

  const value = {
    trackingEnabled,
    googleMapsKey,
    loading,
    starting,
    stopping,
    isTracking,
    activeTrip,
    points,
    latestPoint: points[points.length - 1] || null,
    distanceKm,
    elapsedSeconds,
    stoppedSeconds,
    stops,
    isBreakActive,
    activeBreak,
    setActiveBreak,
    breaks,
    tripPhotos,
    breakDescription,
    setBreakDescription,
    uploadingPhoto,
    error,
    pendingSyncCount,
    lastSyncAt,
    gpsAccuracyM,
    loadState,
    handleStartTrip,
    handleStopTrip,
    startBreak,
    endBreak,
    handlePhotoUpload,
    handleTripPhotoUpload,
  };

  return (
    <CurrentEmployeeFieldTrackingContext.Provider value={value}>
      {children}
    </CurrentEmployeeFieldTrackingContext.Provider>
  );
};

export default CurrentEmployeeFieldTrackingProvider;
