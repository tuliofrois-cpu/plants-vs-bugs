import React, { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import { useStore } from "@nanostores/react";
import { PlantsVsBugsScene } from "./game/PlantsVsBugsScene";
import { $pvbGame, $selectedPlant, pvbResetGame, type PlantType } from "./lib/plantsVsBugsStore";
import { PLANT_CONFIGS } from "./game/Plant";

const PLANT_TYPES: PlantType[] = ["cactus", "mushroom", "sunflower"];

export const PlantsVsBugsGamePage: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [gameKey, setGameKey] = useState(0);
  const { towerHp, maxTowerHp, gameOver, gameWon, wave, energy } = useStore($pvbGame);
  const selectedPlant = useStore($selectedPlant);

  const handleRestart = () => {
    pvbResetGame();
    setGameKey((k) => k + 1);
  };

  useEffect(() => {
    const parent = hostRef.current;
    if (!parent) return;

    const readSize = () => ({
      width: Math.max(320, parent.clientWidth),
      height: Math.max(240, parent.clientHeight),
    });

    const { width, height } = readSize();

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      width,
      height,
      pixelArt: true,
      roundPixels: true,
      antialias: false,
      backgroundColor: "#1a3d1a",
      fps: { smoothStep: false },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        autoRound: true,
      },
      scene: [PlantsVsBugsScene],
    });

    game.canvas.style.imageRendering = "pixelated";

    const ro = new ResizeObserver(() => {
      const { width: w, height: h } = readSize();
      game.scale.resize(w, h);
    });
    ro.observe(parent);

    return () => {
      ro.disconnect();
      game.destroy(true);
    };
  }, [gameKey]);

  return (
    <div className="fixed inset-0 bg-[#1a3d1a]">
      {/* Phaser canvas */}
      <div ref={hostRef} className="fixed inset-0 overflow-hidden" />

      {/* HUD */}
      <div className="fixed top-3 left-3 z-10 bg-black/60 text-white font-mono text-sm px-3 py-1 rounded pointer-events-none space-y-0.5">
        <div>Torre HP: {towerHp} / {maxTowerHp}</div>
        <div>Wave: {wave}</div>
        <div>⚡ Energia: {energy}</div>
      </div>

      {/* Game Over screen */}
      {gameOver && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/60">
          <div className="text-center">
            <p className="text-red-400 font-mono font-bold text-5xl">GAME OVER</p>
            <p className="text-white font-mono text-lg mt-4">A torre foi destruída!</p>
            <button
              onClick={handleRestart}
              className="mt-6 px-6 py-2 bg-white/20 hover:bg-white/30 text-white font-mono rounded border border-white/40 transition-colors"
            >
              Jogar Novamente
            </button>
          </div>
        </div>
      )}

      {/* Plant selection bar */}
      {!gameOver && !gameWon && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-2">
          {PLANT_TYPES.map((type) => {
            const cfg = PLANT_CONFIGS[type];
            const isSelected = selectedPlant === type;
            const canAfford  = energy >= cfg.cost;
            return (
              <button
                key={type}
                onClick={() => $selectedPlant.set(type)}
                className={[
                  "flex flex-col items-center px-4 py-2 rounded border-2 font-mono text-sm transition-colors",
                  isSelected ? "border-yellow-400 bg-black/80 text-white" : "border-gray-600 bg-black/60 text-gray-300",
                  !canAfford ? "opacity-50" : "",
                ].join(" ")}
              >
                <span className="text-2xl">{cfg.emoji}</span>
                <span>{cfg.label}</span>
                <span className="text-yellow-300">{cfg.cost} ⚡</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Win screen */}
      {gameWon && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/60">
          <div className="text-center">
            <p className="text-green-400 font-mono font-bold text-5xl">VOCÊ VENCEU!</p>
            <p className="text-white font-mono text-lg mt-4">Você sobreviveu às {wave} waves!</p>
            <button
              onClick={handleRestart}
              className="mt-6 px-6 py-2 bg-white/20 hover:bg-white/30 text-white font-mono rounded border border-white/40 transition-colors"
            >
              Jogar Novamente
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
