/**
 * Admin SSE Hook - Phase 6
 * 
 * Server-Sent Events connection for live admin activity feed.
 * Replaces WebSocket with SSE per Phase 5 backend implementation.
 * 
 * Features:
 * - Bearer token authentication
 * - Auto-reconnect with exponential backoff
 * - Graceful 401/403 handling
 * - Connection state management
 * - localStorage persistence for ON/OFF toggle
 */
import { useState, useEffect, useCallback, useRef } from 'react';

const API_BASE = process.env.REACT_APP_BACKEND_URL || '';
const SSE_ENDPOINT = `${API_BASE}/api/admin/activity/stream`;
const STORAGE_KEY = 'adminLiveActivityEnabled';
const MAX_EVENTS = 50;
const RECONNECT_BASE_DELAY = 1000;
const RECONNECT_MAX_DELAY = 30000;

export function useAdminSSE() {
  // Persisted enabled state
  const [enabled, setEnabled] = useState(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === 'true';
  });
  
  const [isConnected, setIsConnected] = useState(false);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState(null);
  const [authError, setAuthError] = useState(null);
  
  const eventSourceRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimeoutRef = useRef(null);
  const mountedRef = useRef(true);

  // Calculate backoff delay
  const getReconnectDelay = () => {
    const delay = Math.min(
      RECONNECT_BASE_DELAY * Math.pow(2, reconnectAttemptRef.current),
      RECONNECT_MAX_DELAY
    );
    return delay + Math.random() * 1000; // Add jitter
  };

  // Get auth token
  const getToken = useCallback(() => {
    return localStorage.getItem('adminSessionId');
  }, []);

  // Connect to SSE stream
  const connect = useCallback(() => {
    const token = getToken();
    if (!token) {
      setAuthError('No admin session. Please log in.');
      setIsConnected(false);
      return;
    }

    // Close existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    setError(null);
    setAuthError(null);

    try {
      // Use fetch with EventSource polyfill pattern for auth headers
      // Native EventSource doesn't support custom headers, so we use fetch + ReadableStream
      const controller = new AbortController();
      
      fetch(SSE_ENDPOINT, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        signal: controller.signal,
      }).then(async (response) => {
        if (!mountedRef.current) return;

        if (response.status === 401 || response.status === 403) {
          setAuthError(response.status === 401 
            ? 'Session expired. Please log in again.' 
            : 'Insufficient access. Admin privileges required.');
          setIsConnected(false);
          return;
        }

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        setIsConnected(true);
        reconnectAttemptRef.current = 0;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        // Store controller for cleanup
        eventSourceRef.current = { close: () => controller.abort() };

        while (true) {
          const { done, value } = await reader.read();
          
          if (done || !mountedRef.current) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          let eventType = 'message';
          let eventData = '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              eventType = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              eventData = line.slice(6);
            } else if (line === '' && eventData) {
              // End of event
              try {
                const data = JSON.parse(eventData);
                
                if (eventType === 'connected') {
                  console.log('SSE connected:', data);
                } else if (eventType === 'activity') {
                  setEvents(prev => [data, ...prev].slice(0, MAX_EVENTS));
                } else if (eventType === 'ping') {
                  // Keepalive, ignore
                }
              } catch (e) {
                console.warn('Failed to parse SSE event:', e);
              }
              eventData = '';
              eventType = 'message';
            }
          }
        }

        // Stream ended
        if (mountedRef.current) {
          setIsConnected(false);
          scheduleReconnect();
        }

      }).catch((err) => {
        if (!mountedRef.current) return;
        if (err.name === 'AbortError') return;
        
        console.error('SSE connection error:', err);
        setError(err.message);
        setIsConnected(false);
        scheduleReconnect();
      });

    } catch (err) {
      console.error('SSE setup error:', err);
      setError(err.message);
      setIsConnected(false);
    }
  }, [getToken]);

  // Schedule reconnection with backoff
  const scheduleReconnect = useCallback(() => {
    if (!enabled || authError || !mountedRef.current) return;
    
    const delay = getReconnectDelay();
    reconnectAttemptRef.current++;
    
    console.log(`SSE reconnecting in ${Math.round(delay / 1000)}s (attempt ${reconnectAttemptRef.current})`);
    
    reconnectTimeoutRef.current = setTimeout(() => {
      if (mountedRef.current && enabled) {
        connect();
      }
    }, delay);
  }, [enabled, authError, connect]);

  // Disconnect from SSE stream
  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsConnected(false);
    reconnectAttemptRef.current = 0;
  }, []);

  // Toggle enabled state
  const toggle = useCallback(() => {
    setEnabled(prev => {
      const newValue = !prev;
      localStorage.setItem(STORAGE_KEY, String(newValue));
      return newValue;
    });
  }, []);

  // Clear events
  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  // Clear auth error and retry
  const retryConnection = useCallback(() => {
    setAuthError(null);
    setError(null);
    reconnectAttemptRef.current = 0;
    connect();
  }, [connect]);

  // Connect/disconnect based on enabled state
  useEffect(() => {
    mountedRef.current = true;
    
    if (enabled && !authError) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      mountedRef.current = false;
      disconnect();
    };
  }, [enabled, authError, connect, disconnect]);

  return {
    enabled,
    isConnected,
    events,
    error,
    authError,
    toggle,
    connect: retryConnection,
    disconnect,
    clearEvents,
  };
}

export default useAdminSSE;
