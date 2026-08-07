import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './use-auth';
import { authFetch } from '@/lib/queryClient';

export function usePushNotifications() {
  const { user } = useAuth();
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window;
    setIsSupported(supported);
    
    if (supported) {
      setPermission(Notification.permission);
      checkSubscription();
    }
  }, [user]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      };
    }
  }, []);

  const handleServiceWorkerMessage = useCallback((event: MessageEvent) => {
    if (event.data?.type === 'PLAY_KNOCK_SOUND') {
      playKnockSound();
    }
  }, []);

  const checkSubscription = async (): Promise<boolean> => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      const hasSubscription = !!subscription;
      setIsSubscribed(hasSubscription);
      // Keep the server's copy of this user's timezone fresh (drives the
      // 7:30 PM day-before reminders) — re-register the existing subscription
      if (hasSubscription && user) {
        const subJson = subscription!.toJSON();
        if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
          authFetch('/api/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              endpoint: subJson.endpoint,
              keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth },
              tzOffset: new Date().getTimezoneOffset()
            })
          }).catch(() => {});
        }
      }
      return hasSubscription;
    } catch (e) {
      console.error('Error checking subscription:', e);
      return false;
    }
  };

  const subscribe = async (): Promise<boolean> => {
    if (!isSupported || !user) return false;

    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      
      if (permissionResult !== 'granted') {
        return false;
      }

      const vapidResponse = await authFetch('/api/push/vapid-key');
      const { publicKey } = await vapidResponse.json();
      
      if (!publicKey) {
        console.error('VAPID public key not available');
        return false;
      }

      const registration = await navigator.serviceWorker.ready;
      
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });

      const subJson = subscription.toJSON();
      
      await authFetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys?.p256dh,
            auth: subJson.keys?.auth
          },
          tzOffset: new Date().getTimezoneOffset()
        })
      });

      setIsSubscribed(true);
      return true;
    } catch (e) {
      console.error('Error subscribing to push:', e);
      return false;
    }
  };

  const unsubscribe = async (): Promise<boolean> => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      
      if (subscription) {
        await authFetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        });
        
        await subscription.unsubscribe();
      }
      
      setIsSubscribed(false);
      return true;
    } catch (e) {
      console.error('Error unsubscribing:', e);
      return false;
    }
  };

  return {
    isSupported,
    isSubscribed,
    permission,
    subscribe,
    unsubscribe,
    playKnockSound
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function playKnockSound() {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    const playKnock = (startTime: number) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      const filterNode = audioContext.createBiquadFilter();
      
      oscillator.connect(filterNode);
      filterNode.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(180, startTime);
      oscillator.frequency.exponentialRampToValueAtTime(60, startTime + 0.08);
      
      filterNode.type = 'lowpass';
      filterNode.frequency.setValueAtTime(800, startTime);
      filterNode.frequency.exponentialRampToValueAtTime(200, startTime + 0.1);
      filterNode.Q.setValueAtTime(1, startTime);
      
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.6, startTime + 0.005);
      gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + 0.12);
      
      oscillator.start(startTime);
      oscillator.stop(startTime + 0.15);
      
      const noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 0.1, audioContext.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseData.length; i++) {
        noiseData[i] = (Math.random() * 2 - 1) * 0.3;
      }
      
      const noiseSource = audioContext.createBufferSource();
      const noiseGain = audioContext.createGain();
      const noiseFilter = audioContext.createBiquadFilter();
      
      noiseSource.buffer = noiseBuffer;
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(audioContext.destination);
      
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(400, startTime);
      noiseFilter.Q.setValueAtTime(2, startTime);
      
      noiseGain.gain.setValueAtTime(0, startTime);
      noiseGain.gain.linearRampToValueAtTime(0.15, startTime + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.08);
      
      noiseSource.start(startTime);
      noiseSource.stop(startTime + 0.1);
    };
    
    const now = audioContext.currentTime;
    playKnock(now);
    playKnock(now + 0.18);
    
    setTimeout(() => {
      audioContext.close();
    }, 500);
  } catch (e) {
    console.error('Error playing knock sound:', e);
  }
}
