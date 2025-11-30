import Dexie, { Table } from 'dexie';
import { Song } from './types';

export class KaraokeDatabase extends Dexie {
  songs!: Table<Song, number>;

  constructor() {
    super('KaraokeDB');
  }
}

export const db = new KaraokeDatabase();

db.version(1).stores({
  songs: '++id, title, artist'
});

// Seed database with some classics if empty
export const seedDatabase = async () => {
  const count = await db.songs.count();
  if (count === 0) {
    const seeds: Song[] = [
      {
        title: "Bohemian Rhapsody",
        artist: "Queen",
        videoId: "fJ9rUzIMcZQ",
        thumbnail: "https://img.youtube.com/vi/fJ9rUzIMcZQ/0.jpg"
      },
      {
        title: "Don't Stop Believin'",
        artist: "Journey",
        videoId: "1k8craCGpgs",
        thumbnail: "https://img.youtube.com/vi/1k8craCGpgs/0.jpg"
      },
      {
        title: "I Want It That Way",
        artist: "Backstreet Boys",
        videoId: "4fndeDfaWCg",
        thumbnail: "https://img.youtube.com/vi/4fndeDfaWCg/0.jpg"
      },
      {
        title: "Sweet Caroline",
        artist: "Neil Diamond",
        videoId: "1vhFnTjia_I",
        thumbnail: "https://img.youtube.com/vi/1vhFnTjia_I/0.jpg"
      },
      {
        title: "Dancing Queen",
        artist: "ABBA",
        videoId: "xFrGuyw1V8s",
        thumbnail: "https://img.youtube.com/vi/xFrGuyw1V8s/0.jpg"
      },
      {
        title: "Mr. Brightside",
        artist: "The Killers",
        videoId: "gGdGFtwCNBE",
        thumbnail: "https://img.youtube.com/vi/gGdGFtwCNBE/0.jpg"
      },
      {
        title: "Shallow",
        artist: "Lady Gaga, Bradley Cooper",
        videoId: "bo_efYhYU2A",
        thumbnail: "https://img.youtube.com/vi/bo_efYhYU2A/0.jpg"
      },
      {
        title: "Wonderwall",
        artist: "Oasis",
        videoId: "6hzrDeceEKc",
        thumbnail: "https://img.youtube.com/vi/6hzrDeceEKc/0.jpg"
      }
    ];
    await db.songs.bulkAdd(seeds);
  }
};