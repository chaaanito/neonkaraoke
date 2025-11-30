import React, { useEffect, useState } from 'react';
import { seedDatabase } from './db';
import HostScreen from './components/HostScreen';
import RemoteScreen from './components/RemoteScreen';

enum AppMode {
  LANDING = 'LANDING',
  HOST = 'HOST',
  REMOTE = 'REMOTE'
}

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.LANDING);
  const [isSeeding, setIsSeeding] = useState(true);

  useEffect(() => {
    // Seed DB on startup
    seedDatabase().then(() => setIsSeeding(false));
    
    // Check URL hash for direct links (e.g. /#host or /#remote)
    const hash = window.location.hash;
    if (hash === '#host') setMode(AppMode.HOST);
    if (hash === '#remote') setMode(AppMode.REMOTE);

    const handleHashChange = () => {
       const h = window.location.hash;
       if (h === '#host') setMode(AppMode.HOST);
       else if (h === '#remote') setMode(AppMode.REMOTE);
       else setMode(AppMode.LANDING);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (isSeeding) {
    return <div className="h-screen bg-black text-white flex items-center justify-center">Loading Library...</div>;
  }

  if (mode === AppMode.HOST) {
    return <HostScreen />;
  }

  if (mode === AppMode.REMOTE) {
    return <RemoteScreen />;
  }

  return (
    <div className="h-screen bg-black flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Background Ambience */}
      <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-gray-800 via-black to-black opacity-80 z-0"></div>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-pink-600/20 rounded-full blur-[100px] z-0"></div>
      <div className="absolute bottom-0 right-0 w-80 h-80 bg-purple-600/20 rounded-full blur-[80px] z-0"></div>

      <div className="z-10 text-center max-w-2xl w-full">
        <h1 
          onClick={() => window.location.hash = ''}
          className="cursor-pointer hover:scale-105 transition-transform text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 mb-6 drop-shadow-lg"
        >
          NeonKaraoke
        </h1>
        <p className="text-gray-400 text-xl mb-12">
          The ultimate browser-based distributed karaoke system.
        </p>

        <div className="grid md:grid-cols-2 gap-6">
          <button 
            onClick={() => {
              window.location.hash = 'host';
              setMode(AppMode.HOST);
            }}
            className="group relative p-8 bg-gray-900 rounded-2xl border border-gray-800 hover:border-pink-500 transition-all duration-300 hover:shadow-[0_0_30px_rgba(236,72,153,0.3)] text-left"
          >
            <div className="absolute top-4 right-4 bg-gray-800 p-2 rounded-lg group-hover:bg-pink-500 transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-2xl font-bold text-white mb-2">Host a Party</h3>
            <p className="text-gray-500 text-sm group-hover:text-gray-400">Launch the main player screen on your TV or monitor.</p>
          </button>

          <button 
            onClick={() => {
              window.location.hash = 'remote';
              setMode(AppMode.REMOTE);
            }}
            className="group relative p-8 bg-gray-900 rounded-2xl border border-gray-800 hover:border-purple-500 transition-all duration-300 hover:shadow-[0_0_30px_rgba(168,85,247,0.3)] text-left"
          >
             <div className="absolute top-4 right-4 bg-gray-800 p-2 rounded-lg group-hover:bg-purple-500 transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-2xl font-bold text-white mb-2">Join Remote</h3>
            <p className="text-gray-500 text-sm group-hover:text-gray-400">Use your phone to browse songs and control playback.</p>
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;