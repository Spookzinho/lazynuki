import { useEffect, useMemo, type FC } from 'react';
import { HomeView } from './components/home/HomeView';
import { RoomView } from './components/room/RoomView';
import { roomSession } from './services/roomSession';
import { useRoomStore } from './store/roomStore';

function extractInitialRoomCode(): string | undefined {
  const match = window.location.pathname.match(/^\/room\/([^/]+)/);
  if (!match?.[1]) return undefined;
  return decodeURIComponent(match[1]).toUpperCase();
}

export const App: FC = () => {
  const room = useRoomStore((s) => s.room);
  const initialRoomCode = useMemo(() => extractInitialRoomCode(), []);

  useEffect(() => {
    roomSession.ensureSocket();
  }, []);

  return room ? <RoomView /> : <HomeView initialRoomCode={initialRoomCode} />;
};

export default App;
