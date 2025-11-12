import { useRef, useState, useEffect } from "react";

// Audio files in different formats for better browser compatibility
const NOTIFICATION_SOUNDS = {
  default: "/assets/sounds/notification.mp3",
  fallback: "/assets/sounds/notification.wav",
};

const useNotificationSound = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const hasInteractedRef = useRef<boolean>(false);
  const pendingPlayRef = useRef<boolean>(false);

  // Creates an audio context on first user interaction
  const initializeAudioContext = () => {
    if (!audioContextRef.current) {
      try {
        const AudioContextClass =
          window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          audioContextRef.current = new AudioContextClass();
        }
      } catch (error) {
        console.warn("Could not create AudioContext:", error);
      }
    }

    return audioContextRef.current;
  };

  // Initialize audio on component mount
  useEffect(() => {
    // Create audio element but don't load yet
    const audio = new Audio();
    audio.preload = "none"; // Don't preload until user interacts
    audio.volume = 0.5;

    // Set source only when needed
    audio.src = NOTIFICATION_SOUNDS.default;

    // Store reference
    audioRef.current = audio;

    // Add interaction listeners to the document
    const markInteracted = () => {
      if (!hasInteractedRef.current) {
        hasInteractedRef.current = true;

        // Initialize audio context on first interaction
        const audioContext = initializeAudioContext();
        if (audioContext && audioContext.state === "suspended") {
          audioContext.resume();
        }

        // Load audio after interaction
        if (audioRef.current) {
          audioRef.current.load();
        }

        // If there was a pending play request, try to play now
        if (pendingPlayRef.current && audioRef.current) {
          audioRef.current.play().catch((err) => {
            console.warn("Still unable to play audio after interaction:", err);
          });
          pendingPlayRef.current = false;
        }

        // Remove listeners once we've detected interaction
        document.removeEventListener("click", markInteracted);
        document.removeEventListener("touchstart", markInteracted);
        document.removeEventListener("keydown", markInteracted);
      }
    };

    // Add interaction detection to document
    document.addEventListener("click", markInteracted);
    document.addEventListener("touchstart", markInteracted);
    document.addEventListener("keydown", markInteracted);

    return () => {
      // Clean up
      document.removeEventListener("click", markInteracted);
      document.removeEventListener("touchstart", markInteracted);
      document.removeEventListener("keydown", markInteracted);

      if (audioContextRef.current) {
        audioContextRef.current.close().catch((err) => {
          console.warn("Error closing AudioContext:", err);
        });
      }
    };
  }, []);

  // Create a simple beep sound using the Web Audio API as fallback
  const createBeepSound = () => {
    try {
      const audioContext = audioContextRef.current || initializeAudioContext();
      if (!audioContext) return false;

      // If context is suspended, we can't play
      if (audioContext.state === "suspended") {
        if (hasInteractedRef.current) {
          audioContext.resume().catch((err) => {
            console.warn("Failed to resume audio context:", err);
          });
        }
        return false;
      }

      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.type = "sine";
      oscillator.frequency.value = 800; // 800Hz beep
      gainNode.gain.value = 0.2; // Lower volume

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.3); // 300ms beep

      return true;
    } catch (error) {
      console.error("Failed to create synthesized beep sound:", error);
      return false;
    }
  };

  const playNotificationSound = () => {
    // If user hasn't interacted, mark as pending and use fallback
    if (!hasInteractedRef.current) {
      pendingPlayRef.current = true;
      console.warn(
        "Audio playback requires user interaction first. Sound will play after user interacts with the page."
      );
      return createBeepSound();
    }

    try {
      if (audioRef.current) {
        // Reset audio if it's already playing
        audioRef.current.pause();
        audioRef.current.currentTime = 0;

        // Try to play with promise handling
        audioRef.current.play().catch((error) => {
          console.warn("Failed to play notification sound:", error);

          // Fallback to the Web Audio API beep
          createBeepSound();

          // Try fallback audio format if we have one
          if (
            error.name === "NotSupportedError" &&
            NOTIFICATION_SOUNDS.fallback
          ) {
            const fallbackAudio = new Audio(NOTIFICATION_SOUNDS.fallback);
            fallbackAudio.volume = 0.5;
            fallbackAudio.play().catch((err) => {
              console.warn("Fallback audio also failed:", err);
            });
          }
        });
      } else {
        // If audio element is not available, use beep sound
        createBeepSound();
      }
    } catch (error) {
      console.error("Error playing notification sound:", error);
      createBeepSound();
    }
  };

  return playNotificationSound;
};

export default useNotificationSound;
