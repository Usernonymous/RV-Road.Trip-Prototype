import { useEffect, useRef, useState } from 'react';
import { Game, type HudSnapshot } from '@/game/Game';
import { Hud } from '@/ui/Hud';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({ speedKmh: 0, gear: 'P', firstPerson: false });

  useEffect(() => {
    if (!canvasRef.current) return;
    const game = new Game(canvasRef.current, (snapshot) => setHud(snapshot));
    game.start();
    return () => game.dispose();
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-sky-300">
      <canvas ref={canvasRef} className="block h-full w-full" />
      <Hud {...hud} />
    </div>
  );
}
