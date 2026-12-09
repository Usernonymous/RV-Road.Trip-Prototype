import { useEffect, useRef, useState } from 'react';
import { Game, type HudSnapshot } from '@/game/Game';
import { Hud } from '@/ui/Hud';

const initialHud: HudSnapshot = {
  speedKmh: 0, gear: 'H', firstPerson: false, walking: false, nearVehicle: false, tripProgress: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(initialHud);

  useEffect(() => {
    if (!canvasRef.current) return;
    const game = new Game(canvasRef.current, (snapshot) => setHud(snapshot));
    gameRef.current = game;
    game.start();
    return () => {
      gameRef.current = null;
      game.dispose();
    };
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-sky-300">
      <canvas ref={canvasRef} className="block h-full w-full" />
      <Hud {...hud}
        onShiftUp={() => gameRef.current?.shiftGear(1)}
        onShiftDown={() => gameRef.current?.shiftGear(-1)}
        onToggleSeat={() => gameRef.current?.toggleSeat()}
      />
    </div>
  );
}
