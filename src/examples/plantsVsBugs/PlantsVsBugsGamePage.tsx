import React, { useEffect, useRef, useState, useCallback } from "react";
import Phaser from "phaser";
import { useStore } from "@nanostores/react";
import { PlantsVsBugsScene } from "./game/PlantsVsBugsScene";
import { $devStartWave, $pvbGame, $selectedPlant, pvbResetGame, type PlantType } from "./lib/plantsVsBugsStore";
import { PLANT_CONFIGS } from "./game/Plant";

const PLANT_TYPES: PlantType[] = ["cactus", "mushroom", "sunflower"];

export const PlantsVsBugsGamePage: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [gameKey, setGameKey] = useState(0);
  const [devOpen, setDevOpen] = useState(false);
  const { towerHp, maxTowerHp, gameOver, gameWon, wave, energy } = useStore($pvbGame);
  const selectedPlant = useStore($selectedPlant);

  const handleRestart = useCallback(() => {
    pvbResetGame();
    setGameKey((k) => k + 1);
  }, []);

  const jumpToWave = useCallback((w: number) => {
    $devStartWave.set(w);
    pvbResetGame();
    setGameKey((k) => k + 1);
    setDevOpen(false);
  }, []);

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

      {/* DEV panel */}
      <div className="fixed top-3 right-3 z-30 flex flex-col items-end gap-1">
        <button
          onClick={() => setDevOpen((o) => !o)}
          className="px-2 py-0.5 bg-yellow-500/80 hover:bg-yellow-400 text-black font-mono text-xs rounded font-bold"
        >
          DEV
        </button>
        {devOpen && (
          <div className="bg-black/90 border border-yellow-500/60 rounded p-2 flex flex-col gap-1">
            <p className="text-yellow-400 font-mono text-xs mb-1">Pular para wave:</p>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((w) => (
                <button
                  key={w}
                  onClick={() => jumpToWave(w)}
                  className={[
                    "w-8 h-8 font-mono text-sm rounded border transition-colors",
                    wave === w && !gameOver && !gameWon
                      ? "border-yellow-400 bg-yellow-400/20 text-yellow-300"
                      : "border-gray-600 bg-gray-800 text-white hover:border-yellow-500",
                  ].join(" ")}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        )}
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
