import React, { useEffect, useState, useRef } from 'react';
import Peer, { DataConnection } from 'peerjs';
import { Song, MessageType, PeerMessage } from '../types';
import Player from './Player';

const generateShortId = () => {
  // Generate a random 4-char string (uppercase)
  return Math.random().toString(36).substring(2, 6).toUpperCase();
};

const HostScreen: React.FC = () => {
  const [peerId, setPeerId] = useState<string>('');
  const [queue, setQueue] = useState<Song[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [connections, setConnections] = useState<DataConnection[]>([]);
  const peerRef = useRef<Peer | null>(null);

  // Construct URL for the remote
  const remoteUrl = `${window.location.protocol}//${window.location.host}${window.location.pathname}#remote`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(remoteUrl)}&bgcolor=ffffff&color=000000&margin=10`;

  useEffect(() => {
    const id = generateShortId();
    // Prefix to avoid collisions on public server
    const fullId = `neon-karaoke-${id}`;
    
    // Configure with free public STUN servers for better connectivity
    const peer = new Peer(fullId, {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun3.l.google.com:19302' },
          { urls: 'stun:stun4.l.google.com:19302' },
        ]
      }
    });
    
    peer.on('open', (id) => {
      console.log('My peer ID is: ' + id);
      setPeerId(id.replace('neon-karaoke-', '')); // Display only the short code
    });

    peer.on('connection', (conn) => {
      setConnections(prev => [...prev, conn]);
      
      // Sync initial state to new remote
      setTimeout(() => {
        conn.send({ type: MessageType.SYNC_QUEUE, payload: queue });
        conn.send({ type: MessageType.SYNC_NOW_PLAYING, payload: currentSong });
      }, 500);

      conn.on('data', (data: unknown) => {
        const msg = data as PeerMessage;
        handleMessage(msg);
      });

      conn.on('close', () => {
        setConnections(prev => prev.filter(c => c !== conn));
      });
    });

    peerRef.current = peer;

    return () => {
      peer.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Broadcast state changes to all remotes
  useEffect(() => {
    connections.forEach(conn => {
      if (conn.open) {
        conn.send({ type: MessageType.SYNC_QUEUE, payload: queue });
        conn.send({ type: MessageType.SYNC_NOW_PLAYING, payload: currentSong });
      }
    });
  }, [queue, currentSong, connections]);

  const handleMessage = (msg: PeerMessage) => {
    switch (msg.type) {
      case MessageType.QUEUE_SONG:
        setQueue(prev => {
          // If nothing is playing, play immediately
          if (!currentSong && prev.length === 0) {
             // Will be handled by the effect watching queue/currentSong interaction
             // But actually, state updates are batched.
             // We'll just add to queue and let the "Play Next" logic handle it if needed
          }
          return [...prev, msg.payload];
        });
        break;
      case MessageType.PLAY:
        setIsPlaying(true);
        break;
      case MessageType.PAUSE:
        setIsPlaying(false);
        break;
      case MessageType.SKIP:
        handleSongEnd();
        break;
    }
  };

  // Auto-play logic
  useEffect(() => {
    if (!currentSong && queue.length > 0) {
      const nextSong = queue[0];
      setQueue(prev => prev.slice(1));
      setCurrentSong(nextSong);
      setIsPlaying(true);
    }
  }, [queue, currentSong]);

  const handleSongEnd = () => {
    if (queue.length > 0) {
      const nextSong = queue[0];
      setQueue(prev => prev.slice(1));
      setCurrentSong(nextSong);
      setIsPlaying(true);
    } else {
      setCurrentSong(null);
      setIsPlaying(false);
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] bg-gray-900 text-white p-4 lg:p-6 overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 flex justify-between items-center mb-4 lg:mb-6 bg-gray-800/50 p-3 lg:p-4 rounded-xl border border-gray-700">
        <div 
          onClick={() => window.location.hash = ''}
          className="cursor-pointer hover:opacity-80 transition-opacity"
          title="Return to Main Menu"
        >
          <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
            Neon<span className="text-white">Karaoke</span>
          </h1>
        </div>
        <div className="flex items-center space-x-4">
          <div className="text-right hidden sm:block">
            <p className="text-xs text-gray-400 uppercase tracking-widest">Join Code</p>
            <p className="text-3xl lg:text-4xl font-mono font-bold text-pink-500 tracking-wider leading-none">{peerId || '...'}</p>
          </div>
          <div className="text-right block sm:hidden">
            <p className="text-2xl font-mono font-bold text-pink-500 tracking-wider leading-none">{peerId || '...'}</p>
          </div>
          
          {/* QR Code Hover Container */}
          <div className="relative group">
            <div className="h-10 w-10 lg:h-12 lg:w-12 bg-white p-1 rounded-lg cursor-pointer hover:scale-105 transition-transform">
               <div className="w-full h-full bg-gray-900 rounded flex items-center justify-center text-[10px] text-center text-gray-500 group-hover:bg-white group-hover:text-black transition-colors">
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4h2v-4zM5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                 </svg>
               </div>
            </div>

            {/* Tooltip with Large QR */}
            <div className="absolute top-14 right-0 hidden group-hover:block p-3 bg-white rounded-xl shadow-2xl border border-gray-200 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="w-48 h-48 bg-gray-100 rounded-lg overflow-hidden">
                <img src={qrCodeUrl} alt="Scan to join" className="w-full h-full object-contain" />
              </div>
              <p className="text-black text-center mt-2 text-xs font-bold uppercase tracking-wide">Scan to Join Remote</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content - Flex responsive column on mobile, row on desktop */}
      <div className="flex flex-1 flex-col lg:flex-row gap-4 lg:gap-6 min-h-0">
        
        {/* Left: Player - Takes Priority */}
        <div className="flex-grow flex flex-col min-h-0 min-w-0">
          <div className="flex-grow rounded-2xl overflow-hidden shadow-2xl relative">
             <Player 
               song={currentSong} 
               isPlaying={isPlaying} 
               onEnded={handleSongEnd}
             />
          </div>
          
          {/* Now Playing Info */}
          <div className="mt-4 p-4 lg:p-6 bg-gray-800 rounded-xl border border-gray-700 flex-shrink-0">
            {currentSong ? (
              <div>
                <h2 className="text-xl lg:text-2xl font-bold truncate">{currentSong.title}</h2>
                <p className="text-lg lg:text-xl text-pink-400">{currentSong.artist}</p>
              </div>
            ) : (
              <div className="text-gray-500">Waiting for requests...</div>
            )}
          </div>
        </div>

        {/* Right: Queue - Smaller Width on Desktop (w-72) */}
        <div className="w-full lg:w-72 h-48 lg:h-auto flex-shrink-0 flex flex-col bg-gray-800 rounded-xl border border-gray-700 shadow-xl overflow-hidden">
          <div className="p-3 lg:p-4 bg-gray-800 border-b border-gray-700 flex-shrink-0">
            <h2 className="text-base lg:text-lg font-bold flex items-center">
              <span className="w-2 h-2 bg-pink-500 rounded-full mr-2 animate-pulse"></span>
              Up Next
            </h2>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 lg:space-y-3">
            {queue.length === 0 ? (
              <div className="text-center text-gray-500 py-8 opacity-60">
                <p>Queue is empty</p>
              </div>
            ) : (
              queue.map((song, idx) => (
                <div key={idx} className="flex items-center gap-2 lg:gap-3 p-2 lg:p-3 bg-gray-700/50 rounded-lg border border-gray-600/50 transition hover:bg-gray-700">
                  <div className="w-10 h-10 lg:w-12 lg:h-12 rounded overflow-hidden flex-shrink-0 bg-black">
                    <img src={song.thumbnail} alt={song.title} className="w-full h-full object-cover opacity-80" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-xs lg:text-sm truncate text-white">{song.title}</p>
                    <p className="text-[10px] lg:text-xs text-gray-400 truncate">{song.artist}</p>
                  </div>
                  <span className="text-xs font-mono text-gray-500">#{idx + 1}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HostScreen;