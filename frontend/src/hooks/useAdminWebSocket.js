import { useState, useEffect, useCallback, useRef } from 'react';

// Determine WebSocket URL based on environment
const getWebSocketUrl = () => {
  const backendUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';
  
  // If we're on localhost, connect directly to backend
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return backendUrl.replace('http', 'ws');
  }
  
  // For production/preview, use the same host with wss
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${window.location.host}`;
};

const WS_URL = getWebSocketUrl();

// Create notification sounds using Web Audio API
const createNotificationSound = (type = 'deposit') => {
  return () => {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      // Different sounds for deposit vs withdrawal
      if (type === 'deposit') {
        // Happy ascending tone for deposits (money in!)
        oscillator.frequency.setValueAtTime(600, audioContext.currentTime);
        oscillator.frequency.linearRampToValueAtTime(900, audioContext.currentTime + 0.15);
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0.25, audioContext.currentTime);
      } else {
        // Alert descending tone for withdrawals
        oscillator.frequency.setValueAtTime(700, audioContext.currentTime);
        oscillator.frequency.linearRampToValueAtTime(400, audioContext.currentTime + 0.2);
        oscillator.type = 'triangle';
        gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
      }
      
      oscillator.start();
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.25);
      oscillator.stop(audioContext.currentTime + 0.25);
    } catch (e) {
      console.log('Audio not available');
    }
  };
};

export function useAdminWebSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState(null);
  const [activities, setActivities] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const soundsRef = useRef({
    deposit: createNotificationSound('deposit'),
    withdrawal: createNotificationSound('withdrawal')
  });

  const connect = useCallback(() => {
    // Get admin session from localStorage (using adminSessionId key)
    const sessionId = localStorage.getItem('adminSessionId');
    if (!sessionId) {
      console.log('No admin session found');
      return;
    }

    try {
      // Close existing connection
      if (wsRef.current) {
        wsRef.current.close();
      }

      const wsUrl = `${WS_URL}/ws/admin?token=${sessionId}`;
      console.log('Connecting to WebSocket:', wsUrl);
      
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          setLastMessage(message);

          // Handle different message types
          if (message.type === 'new_deposit' || message.type === 'new_withdrawal') {
            // Add to activities list
            const activity = {
              id: message.data?.request_id || Date.now(),
              type: message.type,
              username: message.data?.username || 'Unknown',
              amount: message.data?.amount || 0,
              paymentMethod: message.data?.payment_method || 'Unknown',
              timestamp: message.timestamp || new Date().toISOString(),
              status: message.data?.status || 'pending'
            };

            setActivities(prev => [activity, ...prev].slice(0, 50)); // Keep last 50

            // Play appropriate notification sound based on type
            if (soundsRef.current) {
              const soundType = message.type === 'new_deposit' ? 'deposit' : 'withdrawal';
              soundsRef.current[soundType]?.();
            }
          }
        } catch (e) {
          console.error('Failed to parse WebSocket message:', e);
        }
      };

      ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);
        setIsConnected(false);
        
        // Reconnect after 5 seconds if not intentional close
        if (event.code !== 1000) {
          reconnectTimeoutRef.current = setTimeout(() => {
            console.log('Attempting to reconnect...');
            connect();
          }, 5000);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      // Send ping every 25 seconds to keep connection alive
      const pingInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send('ping');
        }
      }, 25000);

      return () => {
        clearInterval(pingInterval);
      };

    } catch (e) {
      console.error('Failed to connect WebSocket:', e);
    }
  }, []);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (wsRef.current) {
      wsRef.current.close(1000, 'User disconnected');
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const clearActivities = useCallback(() => {
    setActivities([]);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled(prev => !prev);
  }, []);

  // Update sound refs when soundEnabled changes
  useEffect(() => {
    if (soundEnabled) {
      soundsRef.current = {
        deposit: createNotificationSound('deposit'),
        withdrawal: createNotificationSound('withdrawal')
      };
    } else {
      soundsRef.current = {
        deposit: () => {},
        withdrawal: () => {}
      };
    }
  }, [soundEnabled]);

  // Auto-connect on mount
  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    isConnected,
    lastMessage,
    activities,
    soundEnabled,
    connect,
    disconnect,
    clearActivities,
    toggleSound
  };
}

export default useAdminWebSocket;
