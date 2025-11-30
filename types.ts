export interface Song {
  id?: number;
  title: string;
  artist: string;
  videoId: string; // YouTube Video ID
  thumbnail: string;
}

export enum MessageType {
  QUEUE_SONG = 'QUEUE_SONG',
  REMOVE_SONG = 'REMOVE_SONG',
  PLAY = 'PLAY',
  PAUSE = 'PAUSE',
  SKIP = 'SKIP',
  SYNC_QUEUE = 'SYNC_QUEUE', // Host sending queue state to remote
  SYNC_NOW_PLAYING = 'SYNC_NOW_PLAYING' // Host sending current song to remote
}

export interface PeerMessage {
  type: MessageType;
  payload?: any;
}

export interface PlayerState {
  isPlaying: boolean;
  currentSong: Song | null;
  queue: Song[];
}
