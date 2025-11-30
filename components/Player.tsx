import React, { useEffect, useRef } from 'react';
import { Song } from '../types';

interface PlayerProps {
  song: Song | null;
  isPlaying: boolean;
  onEnded: () => void;
}

// Global declaration for YouTube IFrame API
declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

const Player: React.FC<PlayerProps> = ({ song, isPlaying, onEnded }) => {
  const playerRef = useRef<any>(null);
  const currentVideoIdRef = useRef<string | null>(null);
  const onEndedRef = useRef(onEnded);

  // Update ref when onEnded prop changes to avoid re-initializing player
  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  // Load YouTube API
  useEffect(() => {
    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);
    }
  }, []);

  // Initialize Player or Load New Video
  useEffect(() => {
    // If no song, destroy player if it exists (cleanup)
    if (!song) {
      if (playerRef.current && playerRef.current.destroy) {
        playerRef.current.destroy();
        playerRef.current = null;
        currentVideoIdRef.current = null;
      }
      return;
    }

    const initPlayer = () => {
      if (window.YT && window.YT.Player) {
        // Only act if video ID actually changed
        if (currentVideoIdRef.current !== song.videoId) {
           if (playerRef.current && playerRef.current.loadVideoById) {
             // Player exists, just load new video
             playerRef.current.loadVideoById(song.videoId);
             currentVideoIdRef.current = song.videoId;
           } else {
             // Create new player
             playerRef.current = new window.YT.Player('youtube-player', {
               height: '100%',
               width: '100%',
               videoId: song.videoId,
               playerVars: {
                 autoplay: 1,
                 controls: 0, 
                 modestbranding: 1,
                 rel: 0,
                 fs: 0,
               },
               events: {
                 onReady: (event: any) => {
                    if (isPlaying) event.target.playVideo();
                 },
                 onStateChange: (event: any) => {
                   // YT.PlayerState.ENDED = 0
                   if (event.data === 0) {
                     if (onEndedRef.current) onEndedRef.current();
                   }
                 },
               },
             });
             currentVideoIdRef.current = song.videoId;
           }
        }
      } else {
        setTimeout(initPlayer, 100);
      }
    };

    initPlayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song?.videoId]); // Depend only on videoId, not the whole song object or onEnded

  // Handle Play/Pause props
  useEffect(() => {
    if (playerRef.current && playerRef.current.playVideo && playerRef.current.pauseVideo) {
      if (isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    }
  }, [isPlaying]);

  if (!song) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black/80 text-white rounded-xl border border-white/10 shadow-2xl">
        <div className="text-center">
          <h2 className="text-3xl font-bold mb-4 bg-gradient-to-r from-pink-500 to-purple-500 bg-clip-text text-transparent">Ready to Sing</h2>
          <p className="text-gray-400">Join via remote to start the party</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black rounded-xl overflow-hidden shadow-2xl border border-gray-800">
      <div id="youtube-player" className="w-full h-full" />
    </div>
  );
};

export default Player;