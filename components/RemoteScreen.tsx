import React, { useEffect, useState, useRef } from 'react';
import Peer, { DataConnection } from 'peerjs';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Song, MessageType, PeerMessage } from '../types';

const RemoteScreen: React.FC = () => {
  const [hostId, setHostId] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [status, setStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'search' | 'queue' | 'controls'>('search');
  
  // Filtering & Pagination State
  const [activeFilter, setActiveFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 100;
  
  // Add Song Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newSongUrl, setNewSongUrl] = useState('');
  const [newSongTitle, setNewSongTitle] = useState('');
  const [newSongArtist, setNewSongArtist] = useState('');
  const [isFetchingMeta, setIsFetchingMeta] = useState(false);
  
  // Host State mirrored here
  const [hostQueue, setHostQueue] = useState<Song[]>([]);
  const [nowPlaying, setNowPlaying] = useState<Song | null>(null);

  const connRef = useRef<DataConnection | null>(null);
  const peerRef = useRef<Peer | null>(null);

  // Fetch all songs and sort alphabetically
  const allSongs = useLiveQuery(async () => {
    const songs = await db.songs.toArray();
    return songs.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  });
  
  // Filter Logic
  const getFilteredSongs = () => {
    if (!allSongs) return [];
    let result = allSongs;

    if (searchQuery) {
       const lowerQuery = searchQuery.toLowerCase();
       result = result.filter(song =>
         song.title.toLowerCase().includes(lowerQuery) ||
         song.artist.toLowerCase().includes(lowerQuery)
       );
    } else if (activeFilter !== 'All') {
       if (activeFilter === '#') {
         result = result.filter(song => /^\d/.test(song.title));
       } else {
         result = result.filter(song => song.title.toUpperCase().startsWith(activeFilter));
       }
    }
    return result;
  };

  const filteredSongs = getFilteredSongs();
  
  // Pagination Logic
  const totalPages = Math.ceil(filteredSongs.length / ITEMS_PER_PAGE);
  const currentSongs = filteredSongs.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeFilter]);

  const extractVideoId = (url: string) => {
    const regExp = /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?v=))([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[7].length === 11) ? match[7] : null;
  };

  // Derived state: check if user typed/pasted a URL in search
  const searchIsUrl = extractVideoId(searchQuery);
  const alphabet = ['All', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

  const connectToHost = () => {
    if (!hostId) return;
    setStatus('Connecting...');
    
    // Configure with free public STUN servers for better connectivity
    const peer = new Peer({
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
    peerRef.current = peer;

    peer.on('open', () => {
      const fullId = `neon-karaoke-${hostId.toUpperCase()}`;
      const conn = peer.connect(fullId);
      
      conn.on('open', () => {
        setIsConnected(true);
        setStatus('Connected!');
        connRef.current = conn;
      });

      conn.on('data', (data: unknown) => {
        const msg = data as PeerMessage;
        if (msg.type === MessageType.SYNC_QUEUE) {
          setHostQueue(msg.payload);
        } else if (msg.type === MessageType.SYNC_NOW_PLAYING) {
          setNowPlaying(msg.payload);
        }
      });

      conn.on('close', () => {
        setIsConnected(false);
        setStatus('Disconnected from host.');
      });

      conn.on('error', (err) => {
        setStatus('Connection error: ' + err);
      });
    });

    peer.on('error', (err) => {
      setStatus('Peer error: ' + err.message);
    });
  };

  const sendCommand = (type: MessageType, payload?: any) => {
    if (connRef.current && connRef.current.open) {
      connRef.current.send({ type, payload });
      // Haptic feedback
      if (navigator.vibrate) navigator.vibrate(50);
    }
  };

  const fetchSongMetadata = async (url: string) => {
    const videoId = extractVideoId(url);
    if (!videoId) return;

    setIsFetchingMeta(true);
    try {
      // Use noembed to avoid CORS issues and get basic info
      const res = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
      const data = await res.json();
      
      if (data.title) {
        // Attempt to parse "Artist - Title" format common in music videos
        // Split by " - ", " – ", or ": "
        const parts = data.title.split(/ - | – |: /);
        
        if (parts.length >= 2) {
          // Heuristic: First part is usually Artist, rest is Title
          setNewSongArtist(parts[0].trim());
          setNewSongTitle(parts.slice(1).join(' - ').replace(/(\(Official.*\)|\[Official.*\])/i, '').trim());
        } else {
          setNewSongTitle(data.title.replace(/(\(Official.*\)|\[Official.*\])/i, '').trim());
          // Fallback to channel name if available
          if (data.author_name) {
             setNewSongArtist(data.author_name.replace('VEVO', '').trim());
          }
        }
      }
    } catch (e) {
      console.error("Failed to fetch metadata", e);
    } finally {
      setIsFetchingMeta(false);
    }
  };

  const openAddModalWithUrl = (url: string) => {
    setNewSongUrl(url);
    setNewSongTitle('');
    setNewSongArtist('');
    setIsAddModalOpen(true);
    // Auto fetch
    fetchSongMetadata(url);
  };

  const handleUrlBlur = () => {
    if (newSongUrl && !newSongTitle) {
      fetchSongMetadata(newSongUrl);
    }
  };

  const handleAddSong = async () => {
    const videoId = extractVideoId(newSongUrl);
    
    if (!videoId) {
      alert("Please enter a valid YouTube URL");
      return;
    }

    if (!newSongTitle.trim() || !newSongArtist.trim()) {
      alert("Please enter both title and artist");
      return;
    }

    try {
      // Check if song already exists
      const existingSong = await db.songs.filter(song => song.videoId === videoId).first();
      
      if (existingSong) {
        alert(`This song is already in the library as "${existingSong.title}" by ${existingSong.artist}`);
        return;
      }

      await db.songs.add({
        title: newSongTitle,
        artist: newSongArtist,
        videoId: videoId,
        thumbnail: `https://img.youtube.com/vi/${videoId}/0.jpg`
      });
      
      // Reset form
      setNewSongUrl('');
      setNewSongTitle('');
      setNewSongArtist('');
      setIsAddModalOpen(false);
      setSearchQuery(''); // Clear search if we came from there
    } catch (error) {
      console.error("Failed to add song", error);
      alert("Failed to add song.");
    }
  };

  if (!isConnected) {
    return (
      <div className="h-[100dvh] bg-gray-900 flex flex-col items-center justify-center p-6 text-white relative">
        <button 
          onClick={() => window.location.hash = ''}
          className="absolute top-6 left-6 p-3 bg-gray-800 rounded-full text-gray-400 hover:text-white hover:bg-gray-700 transition border border-gray-700 shadow-lg"
          aria-label="Back to Menu"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </button>

        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <h1 className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-purple-600 mb-2">
              Join Party
            </h1>
            <p className="text-gray-400">Enter the code displayed on the host screen</p>
          </div>
          
          <div className="space-y-4">
            <input
              type="text"
              value={hostId}
              onChange={(e) => setHostId(e.target.value.toUpperCase())}
              placeholder="XXXX"
              className="w-full bg-gray-800 border-2 border-gray-700 rounded-xl p-4 text-center text-3xl font-mono tracking-[0.5em] uppercase focus:border-pink-500 focus:outline-none transition"
              maxLength={4}
            />
            <button
              onClick={connectToHost}
              disabled={hostId.length !== 4}
              className="w-full bg-pink-600 hover:bg-pink-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl transition shadow-lg shadow-pink-600/20"
            >
              Connect
            </button>
            {status && <p className="text-center text-sm text-gray-500 animate-pulse">{status}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] bg-gray-900 text-white flex flex-col overflow-hidden">
      {/* Top Bar: Now Playing - Flex Shrink 0 */}
      <div className="flex-shrink-0 bg-gray-800 border-b border-gray-700 p-4 shadow-lg z-20">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-black rounded overflow-hidden flex-shrink-0">
             {nowPlaying ? <img src={nowPlaying.thumbnail} className="w-full h-full object-cover"/> : null}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-pink-400 uppercase font-bold tracking-wider mb-0.5">Now Playing</p>
            <p className="font-bold truncate">{nowPlaying ? nowPlaying.title : "Nothing playing"}</p>
          </div>
          <button 
            onClick={() => setActiveTab('controls')}
            className={`p-2 rounded-full ${activeTab === 'controls' ? 'bg-pink-500/20 text-pink-500' : 'text-gray-400'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Content Area - Flex Grow */}
      <div className="flex-1 overflow-y-auto p-4 overscroll-contain">
        
        {activeTab === 'search' && (
          <div className="space-y-4 pb-20"> {/* Add padding bottom so content isn't behind fab */}
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Search songs or paste YouTube URL..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg p-3 text-white focus:border-pink-500 outline-none placeholder-gray-500"
              />
              
              {/* Alphabetical Filter Bar - Hide if searching */}
              {!searchQuery && !searchIsUrl && (
                <div className="flex flex-wrap gap-1 justify-center py-2 px-1">
                  {alphabet.map((char) => (
                    <button
                      key={char}
                      onClick={() => setActiveFilter(char)}
                      className={`min-w-[24px] px-2 py-1 rounded text-[10px] font-bold transition-all border ${
                        activeFilter === char 
                          ? 'bg-pink-600 border-pink-600 text-white' 
                          : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500'
                      }`}
                    >
                      {char}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            {/* Special UI if URL detected in search bar */}
            {searchIsUrl ? (
               <div className="bg-gray-800 p-6 rounded-xl border border-pink-500/50 flex flex-col items-center text-center gap-4 animate-in fade-in slide-in-from-bottom-2">
                 <div className="w-16 h-16 bg-pink-500/20 rounded-full flex items-center justify-center text-pink-500 mb-2">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                    </svg>
                 </div>
                 <div>
                   <h3 className="text-lg font-bold text-white">YouTube Link Detected</h3>
                   <p className="text-sm text-gray-400">Add this song to the library to start singing?</p>
                 </div>
                 <button 
                    onClick={() => openAddModalWithUrl(searchQuery)}
                    className="w-full bg-pink-600 hover:bg-pink-500 text-white font-bold py-3 rounded-xl transition shadow-lg shadow-pink-600/20"
                 >
                   Add to Library
                 </button>
               </div>
            ) : (
              <div className="grid gap-3">
                {currentSongs.map(song => (
                  <div key={song.id} className="bg-gray-800 p-3 rounded-lg border border-gray-700 flex items-center gap-3 active:bg-gray-700 transition">
                    <div className="w-16 h-16 bg-black rounded flex-shrink-0 overflow-hidden">
                      <img src={song.thumbnail} alt={song.title} className="w-full h-full object-cover"/>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold truncate">{song.title}</h3>
                      <p className="text-sm text-gray-400 truncate">{song.artist}</p>
                    </div>
                    <button
                      onClick={() => {
                        sendCommand(MessageType.QUEUE_SONG, song);
                        setActiveTab('queue');
                      }}
                      className="bg-pink-600 hover:bg-pink-500 text-white p-2 rounded-full shadow-lg flex-shrink-0"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                    </button>
                  </div>
                ))}

                {/* Pagination Controls */}
                {!searchQuery && filteredSongs.length > ITEMS_PER_PAGE && (
                  <div className="flex justify-between items-center py-4 text-sm">
                    <button 
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-4 py-2 bg-gray-800 rounded-lg disabled:opacity-50 text-white border border-gray-700 hover:bg-gray-700"
                    >
                      Previous
                    </button>
                    <span className="text-gray-400">Page {currentPage} of {totalPages}</span>
                    <button 
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="px-4 py-2 bg-gray-800 rounded-lg disabled:opacity-50 text-white border border-gray-700 hover:bg-gray-700"
                    >
                      Next
                    </button>
                  </div>
                )}

                {filteredSongs.length === 0 && searchQuery && !searchIsUrl && (
                  <div className="text-center text-gray-500 mt-10">
                    <p>No songs found for "{searchQuery}"</p>
                    <p className="text-xs mt-2">Paste a YouTube URL to add it!</p>
                  </div>
                )}
                {filteredSongs.length === 0 && !searchQuery && (
                  <div className="text-center text-gray-500 mt-10 opacity-50">
                    <p>No songs found in this category.</p>
                  </div>
                )}
              </div>
            )}

            {/* Floating Action Button for Adding Songs (always visible unless URL detected) */}
            {!searchIsUrl && (
              <button
                onClick={() => {
                  setIsAddModalOpen(true);
                  setNewSongUrl('');
                  setNewSongTitle('');
                  setNewSongArtist('');
                }}
                className="fixed bottom-20 right-6 bg-pink-600 hover:bg-pink-500 text-white w-14 h-14 rounded-full shadow-2xl flex items-center justify-center z-10 transition transform hover:scale-110 active:scale-95"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
            )}
          </div>
        )}

        {activeTab === 'queue' && (
          <div>
            <h2 className="text-lg font-bold mb-4">Up Next</h2>
            <div className="space-y-3">
              {hostQueue.length === 0 ? (
                <div className="text-center text-gray-500 py-10">Queue is empty. Add some songs!</div>
              ) : (
                hostQueue.map((song, idx) => (
                  <div key={idx} className="bg-gray-800/50 p-3 rounded-lg flex items-center gap-3 border border-gray-700/50">
                     <span className="text-gray-500 font-mono text-sm w-6">#{idx + 1}</span>
                     <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate">{song.title}</p>
                        <p className="text-xs text-gray-400 truncate">{song.artist}</p>
                     </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'controls' && (
          <div className="flex flex-col items-center justify-center h-full space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold">{nowPlaying?.title || "Waiting..."}</h2>
              <p className="text-pink-400 text-lg">{nowPlaying?.artist}</p>
            </div>

            <div className="flex items-center gap-8">
               <button 
                 onClick={() => sendCommand(MessageType.PLAY)}
                 className="p-6 bg-gray-800 rounded-full border border-gray-600 active:scale-95 transition"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
               </button>
               
               <button 
                 onClick={() => sendCommand(MessageType.PAUSE)}
                 className="p-6 bg-gray-800 rounded-full border border-gray-600 active:scale-95 transition"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
               </button>

               <button 
                 onClick={() => sendCommand(MessageType.SKIP)}
                 className="p-6 bg-gray-800 rounded-full border border-gray-600 active:scale-95 transition"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                </svg>
               </button>
            </div>
            <p className="text-gray-500 text-sm">Playback Controls</p>
          </div>
        )}

      </div>

      {/* Add Song Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-gray-800 rounded-2xl w-full max-w-md border border-gray-700 shadow-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
               <h3 className="text-xl font-bold text-white">Add New Song</h3>
               <button onClick={() => setIsAddModalOpen(false)} className="text-gray-400 hover:text-white">
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                   <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                 </svg>
               </button>
            </div>
            
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1 uppercase font-bold">YouTube URL</label>
                <div className="relative">
                  <input
                    type="text"
                    value={newSongUrl}
                    onBlur={handleUrlBlur}
                    onChange={(e) => {
                      setNewSongUrl(e.target.value);
                    }}
                    placeholder="https://youtu.be/..."
                    className="w-full bg-gray-900 border border-gray-600 rounded-lg p-3 text-white focus:border-pink-500 outline-none pr-10"
                  />
                  {isFetchingMeta && (
                     <div className="absolute right-3 top-3.5">
                       <div className="animate-spin h-4 w-4 border-2 border-pink-500 border-t-transparent rounded-full"></div>
                     </div>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1 uppercase font-bold">Song Title</label>
                <input
                  type="text"
                  value={newSongTitle}
                  onChange={(e) => setNewSongTitle(e.target.value)}
                  placeholder={isFetchingMeta ? "Fetching..." : "e.g. Bohemian Rhapsody"}
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg p-3 text-white focus:border-pink-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1 uppercase font-bold">Artist</label>
                <input
                  type="text"
                  value={newSongArtist}
                  onChange={(e) => setNewSongArtist(e.target.value)}
                  placeholder={isFetchingMeta ? "Fetching..." : "e.g. Queen"}
                  className="w-full bg-gray-900 border border-gray-600 rounded-lg p-3 text-white focus:border-pink-500 outline-none"
                />
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 py-3 rounded-xl bg-gray-700 hover:bg-gray-600 font-bold text-gray-300 transition"
              >
                Cancel
              </button>
              <button 
                onClick={handleAddSong}
                className="flex-1 py-3 rounded-xl bg-pink-600 hover:bg-pink-500 font-bold text-white transition shadow-lg shadow-pink-600/20"
              >
                Add Song
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation - Flex Shrink 0 */}
      <div className="flex-shrink-0 bg-gray-800/90 backdrop-blur border-t border-gray-700 flex justify-around p-2 z-30">
        <button 
          onClick={() => setActiveTab('search')}
          className={`flex flex-col items-center p-2 rounded-lg w-1/3 ${activeTab === 'search' ? 'text-pink-500' : 'text-gray-400'}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span className="text-xs font-bold">Search</span>
        </button>
        <button 
          onClick={() => setActiveTab('queue')}
          className={`flex flex-col items-center p-2 rounded-lg w-1/3 ${activeTab === 'queue' ? 'text-pink-500' : 'text-gray-400'}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <span className="text-xs font-bold">Queue</span>
        </button>
        <button 
          onClick={() => setActiveTab('controls')}
          className={`flex flex-col items-center p-2 rounded-lg w-1/3 ${activeTab === 'controls' ? 'text-pink-500' : 'text-gray-400'}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
          <span className="text-xs font-bold">Remote</span>
        </button>
      </div>
    </div>
  );
};

export default RemoteScreen;