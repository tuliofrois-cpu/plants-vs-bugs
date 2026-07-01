import React, { useEffect, useRef, useState, useCallback } from "react";
import Phaser from "phaser";
import { useStore } from "@nanostores/react";
import { PlantsVsBugsScene } from "./game/PlantsVsBugsScene";
import { $devBugFilter, $devStartWave, $nextWeatherEvent, $pvbGame, $selectedPlant, $waveTimer, $weatherRemainingS, pvbCloseShop, pvbOpenShop, pvbRandomOffers, pvbResetGame, type BugType, type PlantType } from "./lib/plantsVsBugsStore";
import { BUG_CONFIGS } from "./game/Bug";
import { PLANT_CONFIGS, getScaledCost } from "./game/Plant";
import { submitScore } from "../../lib/portal/api";
import { getJwt } from "../../lib/portal/url";

type SubmitStatus = "idle" | "sending" | "sent" | "error";

const PLANT_TYPES: PlantType[] = ["cactus", "mushroom", "sunflower"];

function SubmitStatusLine({ status }: { status: SubmitStatus }) {
  if (status === "idle") return null;
  const map: Record<Exclude<SubmitStatus, "idle">, { text: string; cls: string }> = {
    sending: { text: "Enviando pontuação...", cls: "text-gray-400" },
    sent:    { text: "✓ Pontuação enviada!",  cls: "text-green-400" },
    error:   { text: "✗ Falha ao enviar",     cls: "text-gray-500" },
  };
  const { text, cls } = map[status as Exclude<SubmitStatus, "idle">];
  return <p className={`font-mono text-xs mt-2 ${cls}`}>{text}</p>;
}
const BUG_TYPES:   BugType[]   = ["formiga", "besouro", "mosquito", "lagarta"];
const WEATHER_DISPLAY = {
  sol:        { icon: "☀️", label: "Sol Forte — Girassol +10%",    cls: "bg-yellow-900/80 text-yellow-200 border-yellow-500/60" },
  tempestade: { icon: "🌪️", label: "Tempestade — bugs +30% vel",  cls: "bg-gray-800/90  text-gray-100   border-gray-400/60"   },
  geada:      { icon: "❄️", label: "Geada — Pimenta slow +50%",   cls: "bg-blue-900/80  text-blue-200   border-blue-500/60"   },
} as const;
const HS_KEY = "pvb_highscore";

const bugCssColor = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

export const PlantsVsBugsGamePage: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [gameKey, setGameKey]           = useState(0);
  const [devOpen, setDevOpen]           = useState(false);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("idle");
  const devBugFilter = useStore($devBugFilter);
  const [highscore, setHighscore] = useState(() => Number(localStorage.getItem(HS_KEY) ?? 0));
  const [newRecord, setNewRecord] = useState(false);

  const { towerHp, maxTowerHp, gameOver, gameWon, wave, energy, score, shopPhase, shopOffers, plantsInField, weather } = useStore($pvbGame);
  const selectedPlant = useStore($selectedPlant);
  const waveTimer         = useStore($waveTimer);
  const weatherRemainingS = useStore($weatherRemainingS);
  const nextWeatherEvent  = useStore($nextWeatherEvent);

  // Save highscore and submit to API when game ends
  useEffect(() => {
    if (!gameOver && !gameWon) return;

    if (score > highscore) {
      localStorage.setItem(HS_KEY, String(score));
      setHighscore(score);
      setNewRecord(true);
    } else {
      setNewRecord(false);
    }

    const jwt = getJwt();
    if (!jwt) return;

    setSubmitStatus("sending");
    submitScore({ token: jwt, score })
      .then(() => setSubmitStatus("sent"))
      .catch(() => setSubmitStatus("error"));
  }, [gameOver, gameWon, score, highscore]);

  const handleRestart = useCallback(() => {
    pvbResetGame();
    pvbOpenShop(pvbRandomOffers()); // abre a loja antes do Phaser rebootar
    setSubmitStatus("idle");
    setGameKey((k) => k + 1);
  }, []);

  const jumpToWave = useCallback((w: number) => {
    $devStartWave.set(w);
    pvbResetGame();
    $pvbGame.set({ ...$pvbGame.get(), wave: w }); // define wave antes de abrir a loja
    pvbOpenShop(pvbRandomOffers());
    setGameKey((k) => k + 1);
    setDevOpen(false);
  }, []);

  useEffect(() => {
    const parent = hostRef.current;
    if (!parent) return;

    const readSize = () => ({
      width:  Math.max(320, parent.clientWidth),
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
      <div className="fixed top-3 left-3 z-10 bg-black/70 text-white font-mono text-sm px-3 py-2 rounded pointer-events-none space-y-1.5">
        {/* Torre HP */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-white/60">Torre</span>
          <div className="flex gap-0.5">
            {Array.from({ length: maxTowerHp }).map((_, i) => (
              <span key={i} className={i < towerHp ? "text-red-400" : "text-gray-600"} style={{ fontSize: 14 }}>♥</span>
            ))}
          </div>
        </div>
        {/* Wave + cronômetro */}
        <div className="text-xs text-white/80 flex items-center gap-2">
          <span>Wave <span className="text-white font-bold">{wave}</span> / 5</span>
          {!shopPhase && !gameOver && !gameWon && (
            <span className="text-white/50">
              ⏱ {Math.floor(waveTimer / 60)}:{String(waveTimer % 60).padStart(2, "0")}
            </span>
          )}
        </div>
        {/* Energia */}
        <div className="flex items-center gap-1.5">
          <span className="text-yellow-400 text-xs">⚡</span>
          <div className="w-20 h-2 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${Math.min(100, (energy / 200) * 100)}%`,
                background: energy >= 100 ? "#22c55e" : energy >= 50 ? "#eab308" : "#ef4444",
              }}
            />
          </div>
          <span className="text-xs text-white/80">{energy}</span>
        </div>
        {/* Score */}
        <div className="text-xs text-yellow-300">⭐ {score.toLocaleString()}</div>
      </div>

      {/* Weather banner */}
      {!gameOver && !gameWon && !shopPhase && (weather || nextWeatherEvent) && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center gap-1">
          {weather && (
            <span className={`font-mono text-xs px-3 py-1 rounded-full border flex items-center gap-2 ${WEATHER_DISPLAY[weather].cls}`}>
              <span>{WEATHER_DISPLAY[weather].icon} {WEATHER_DISPLAY[weather].label}</span>
              <span className="opacity-70 tabular-nums">{weatherRemainingS}s</span>
            </span>
          )}
          {nextWeatherEvent && (
            <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-black/60 text-white/55 border border-white/20">
              próximo {WEATHER_DISPLAY[nextWeatherEvent.type].icon} em {nextWeatherEvent.inSeconds}s
            </span>
          )}
        </div>
      )}

      {/* DEV panel */}
      <div className="fixed top-3 right-3 z-30 flex flex-col items-end gap-1">
        <button
          onClick={() => setDevOpen((o) => !o)}
          className="px-2 py-0.5 bg-yellow-500/80 hover:bg-yellow-400 text-black font-mono text-xs rounded font-bold"
        >
          DEV
        </button>
        {devOpen && (
          <div className="bg-black/90 border border-yellow-500/60 rounded p-2 flex flex-col gap-2">
            <div>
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
            <div className="border-t border-yellow-500/30 pt-2">
              <p className="text-yellow-400 font-mono text-xs mb-1">Bug de teste:</p>
              <div className="flex gap-1 flex-wrap">
                <button
                  onClick={() => $devBugFilter.set(null)}
                  className={[
                    "px-2 py-1 font-mono text-xs rounded border transition-colors",
                    devBugFilter === null
                      ? "border-yellow-400 bg-yellow-400/20 text-yellow-300"
                      : "border-gray-600 bg-gray-800 text-gray-300 hover:border-yellow-500",
                  ].join(" ")}
                >
                  Todos
                </button>
                {BUG_TYPES.map((type) => {
                  const cfg = BUG_CONFIGS[type];
                  const active = devBugFilter === type;
                  const color = bugCssColor(cfg.color);
                  return (
                    <button
                      key={type}
                      onClick={() => $devBugFilter.set(type)}
                      className={[
                        "flex items-center gap-1 px-2 py-1 font-mono text-xs rounded border transition-colors",
                        active
                          ? "bg-white/10 text-white"
                          : "border-gray-600 bg-gray-800 text-gray-300 hover:border-gray-400",
                      ].join(" ")}
                      style={{ borderColor: active ? color : undefined }}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-sm flex-shrink-0"
                        style={{ background: color }}
                      />
                      {cfg.type}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-yellow-500/30 pt-1">
              <p className="text-yellow-400 font-mono text-xs">
                🏆 Recorde: {highscore.toLocaleString()}
              </p>
              <button
                onClick={() => { localStorage.removeItem(HS_KEY); setHighscore(0); }}
                className="mt-1 text-xs font-mono text-gray-400 hover:text-red-400 transition-colors"
              >
                Zerar recorde
              </button>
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
            <p className="text-yellow-300 font-mono text-2xl mt-3">
              ⭐ {score.toLocaleString()} pts
            </p>
            {newRecord && (
              <p className="text-yellow-400 font-mono text-sm mt-1">🏆 Novo recorde!</p>
            )}
            {!newRecord && highscore > 0 && (
              <p className="text-gray-400 font-mono text-sm mt-1">
                Recorde: {highscore.toLocaleString()} pts
              </p>
            )}
            <SubmitStatusLine status={submitStatus} />
            <button
              onClick={handleRestart}
              className="mt-6 px-6 py-2 bg-white/20 hover:bg-white/30 text-white font-mono rounded border border-white/40 transition-colors"
            >
              Jogar Novamente
            </button>
          </div>
        </div>
      )}

      {/* Wave shop overlay — pointer-events-none no fundo para não pausar o Phaser */}
      {shopPhase && !gameOver && !gameWon && (
        <div className="fixed inset-0 z-20 flex items-end justify-center pb-8 pointer-events-none">
          <div className="pointer-events-auto bg-[#0f2a0f] border border-green-700/70 rounded-xl px-5 py-4 w-full max-w-sm mx-4 shadow-2xl">
            <p className="text-green-400 font-mono text-xs text-center mb-3 tracking-widest uppercase">
              Wave {wave} — Escolha suas plantas
            </p>
            <div className="flex gap-2 justify-center mb-4">
              {shopOffers.map((type, i) => {
                const cfg        = PLANT_CONFIGS[type];
                const inField    = plantsInField[type] ?? 0;
                const cost       = getScaledCost(cfg, inField);
                const isSelected = selectedPlant === type;
                const canAfford  = energy >= cost;
                return (
                  <button
                    key={i}
                    onClick={() => $selectedPlant.set(type)}
                    className={[
                      "flex flex-col items-center flex-1 py-3 rounded-lg border-2 font-mono text-sm transition-colors",
                      isSelected
                        ? "border-yellow-400 bg-yellow-400/10 text-white"
                        : "border-gray-600 bg-black/40 text-gray-300 hover:border-gray-400",
                      !canAfford ? "opacity-40" : "",
                    ].join(" ")}
                  >
                    <span className="text-3xl">{cfg.emoji}</span>
                    <span className="text-xs mt-1">{cfg.label}</span>
                    <span className="text-yellow-300 text-xs">{cost} ⚡</span>
                    {inField > 0 && (
                      <span className="text-gray-400 text-xs">({inField} em campo)</span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => pvbCloseShop()}
              className="w-full py-2 bg-green-700 hover:bg-green-600 active:bg-green-800 text-white font-mono font-bold rounded-lg border border-green-500 transition-colors"
            >
              Iniciar Wave {wave} →
            </button>
          </div>
        </div>
      )}

      {/* Plant selection bar (during active wave) */}
      {!gameOver && !gameWon && !shopPhase && shopOffers.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-2">
          {shopOffers.map((type, i) => {
            const cfg        = PLANT_CONFIGS[type];
            const inField    = plantsInField[type] ?? 0;
            const cost       = getScaledCost(cfg, inField);
            const isSelected = selectedPlant === type;
            const canAfford  = energy >= cost;
            return (
              <button
                key={i}
                onClick={() => $selectedPlant.set(type)}
                className={[
                  "flex flex-col items-center px-4 py-2 rounded border-2 font-mono text-sm transition-colors",
                  isSelected ? "border-yellow-400 bg-black/80 text-white" : "border-gray-600 bg-black/60 text-gray-300",
                  !canAfford ? "opacity-50" : "",
                ].join(" ")}
              >
                <span className="text-2xl">{cfg.emoji}</span>
                <span>{cfg.label}</span>
                <span className="text-yellow-300">{cost} ⚡</span>
                {inField > 0 && (
                  <span className="text-gray-400 text-xs">({inField} em campo)</span>
                )}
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
            <p className="text-yellow-300 font-mono text-2xl mt-3">
              ⭐ {score.toLocaleString()} pts
            </p>
            {newRecord && (
              <p className="text-yellow-400 font-mono text-sm mt-1">🏆 Novo recorde!</p>
            )}
            {!newRecord && highscore > 0 && (
              <p className="text-gray-400 font-mono text-sm mt-1">
                Recorde: {highscore.toLocaleString()} pts
              </p>
            )}
            <SubmitStatusLine status={submitStatus} />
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
