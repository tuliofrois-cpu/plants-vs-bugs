import React, { useEffect, useRef, useState, useCallback } from "react";
import Phaser from "phaser";
import { useStore } from "@nanostores/react";
import { PlantsVsBugsScene } from "./game/PlantsVsBugsScene";
import {
  $devBugFilter, $devMode, $devStartWave, $hoveredSlotPlant, $nextWeatherEvent,
  $pvbGame, $selectedPlant, $waveTimer, $weatherRemainingS,
  pvbCloseShop, pvbOpenShop, pvbRandomOffers, pvbResetGame, pvbToggleSellMode,
  type BugType, type PlantType,
} from "./lib/plantsVsBugsStore";
import { BUG_CONFIGS } from "./game/Bug";
import { PLANT_CONFIGS, getScaledCost } from "./game/Plant";
import { submitScore } from "../../lib/portal/api";
import { getJwt } from "../../lib/portal/url";

type SubmitStatus = "idle" | "sending" | "sent" | "error";

const WEATHER_DISPLAY = {
  sol:        { icon: "☀️", label: "Sol Forte — Girassol +10%",   cls: "bg-yellow-900/80 text-yellow-200 border-yellow-500/60" },
  tempestade: { icon: "🌪️", label: "Tempestade — bugs +30% vel", cls: "bg-gray-800/90  text-gray-100   border-gray-400/60"   },
  geada:      { icon: "❄️", label: "Geada — Pimenta slow +50%",  cls: "bg-blue-900/80  text-blue-200   border-blue-500/60"   },
} as const;

const HS_KEY = "pvb_highscore";
const BUG_TYPES: BugType[] = ["formiga", "besouro", "mosquito", "lagarta"];
const bugCssColor = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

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

export const PlantsVsBugsGamePage: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [gameKey, setGameKey]           = useState(0);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>("idle");
  const [highscore, setHighscore]       = useState(() => Number(localStorage.getItem(HS_KEY) ?? 0));
  const [newRecord, setNewRecord]       = useState(false);

  const devBugFilter = useStore($devBugFilter);
  const devMode      = useStore($devMode);
  const { towerHp, maxTowerHp, gameOver, gameWon, wave, energy, score, shopPhase, shopOffers, plantsInField, weather, sellMode } = useStore($pvbGame);
  const selectedPlant     = useStore($selectedPlant);
  const waveTimer         = useStore($waveTimer);
  const weatherRemainingS = useStore($weatherRemainingS);
  const nextWeatherEvent  = useStore($nextWeatherEvent);
  const hoveredSlotPlant  = useStore($hoveredSlotPlant);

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
    pvbOpenShop(pvbRandomOffers());
    setSubmitStatus("idle");
    setGameKey((k) => k + 1);
  }, []);

  const jumpToWave = useCallback((w: number) => {
    $devStartWave.set(w);
    pvbResetGame();
    $pvbGame.set({ ...$pvbGame.get(), wave: w });
    pvbOpenShop(pvbRandomOffers());
    setGameKey((k) => k + 1);
    $devMode.set(false);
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
      scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH, autoRound: true },
      scene: [PlantsVsBugsScene],
    });
    game.canvas.style.imageRendering = "pixelated";
    const ro = new ResizeObserver(() => {
      const { width: w, height: h } = readSize();
      game.scale.resize(w, h);
    });
    ro.observe(parent);
    return () => { ro.disconnect(); game.destroy(true); };
  }, [gameKey]);

  // Which plant to show in the details panel
  const detailPlant: PlantType | null = hoveredSlotPlant ?? selectedPlant;
  const detailCfg   = detailPlant ? PLANT_CONFIGS[detailPlant] : null;
  const isHovering  = hoveredSlotPlant !== null;

  return (
    <div className="fixed inset-0 flex flex-col bg-[#1a3d1a]">

      {/* ── HUD ── */}
      <div className="h-14 shrink-0 flex items-center gap-6 px-4 bg-black/80 border-b border-green-900/60 z-20">
        {/* HP */}
        <div className="flex items-center gap-1.5">
          <span className="text-red-400 text-sm">❤️</span>
          <div className="flex gap-0.5">
            {Array.from({ length: maxTowerHp }).map((_, i) => (
              <span key={i} className={i < towerHp ? "text-red-400 text-base" : "text-gray-700 text-base"}>♥</span>
            ))}
          </div>
          <span className="text-white/50 font-mono text-xs ml-1">{towerHp}/{maxTowerHp}</span>
        </div>

        {/* Divider */}
        <div className="h-6 w-px bg-white/10" />

        {/* Wave + timer */}
        <div className="flex items-center gap-2">
          <span className="text-gray-400 text-sm">💀</span>
          <span className="text-white font-mono text-sm">Onda <span className="font-bold">{wave}</span>/5</span>
          {!shopPhase && !gameOver && !gameWon && (
            <span className="text-white/40 font-mono text-xs tabular-nums">
              ⏱ {Math.floor(waveTimer / 60)}:{String(waveTimer % 60).padStart(2, "0")}
            </span>
          )}
        </div>

        {/* Divider */}
        <div className="h-6 w-px bg-white/10" />

        {/* Energy */}
        <div className="flex items-center gap-1.5">
          <span className="text-yellow-400 text-sm">⚡</span>
          <span className="text-white font-mono text-sm font-bold">{energy}</span>
        </div>

        {/* Weather info */}
        {!gameOver && !gameWon && !shopPhase && (weather || nextWeatherEvent) && (
          <>
            <div className="h-6 w-px bg-white/10" />
            <div className="flex flex-col gap-0.5">
              {weather && (
                <span className={`font-mono text-xs px-2 py-0.5 rounded border flex items-center gap-1.5 ${WEATHER_DISPLAY[weather].cls}`}>
                  {WEATHER_DISPLAY[weather].icon}
                  <span className="hidden sm:inline">{WEATHER_DISPLAY[weather].label}</span>
                  <span className="tabular-nums opacity-80">{weatherRemainingS}s</span>
                </span>
              )}
              {nextWeatherEvent && (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-black/40 text-white/50 border border-white/15 flex items-center gap-1">
                  <span className="text-white/30">próx</span>
                  {WEATHER_DISPLAY[nextWeatherEvent.type].icon}
                  <span className="tabular-nums">{nextWeatherEvent.inSeconds}s</span>
                </span>
              )}
            </div>
          </>
        )}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Score */}
        <span className="text-yellow-300 font-mono text-xs">⭐ {score.toLocaleString()}</span>

        {/* DEV button */}
        <div className="relative">
          <button
            onClick={() => $devMode.set(!devMode)}
            className={[
              "px-2 py-0.5 font-mono text-xs rounded font-bold transition-colors",
              devMode
                ? "bg-yellow-400 text-black"
                : "bg-yellow-500/70 hover:bg-yellow-400 text-black",
            ].join(" ")}
          >
            DEV
          </button>
          {devMode && (
            <div className="absolute right-0 top-8 bg-black/95 border border-yellow-500/60 rounded p-2 flex flex-col gap-2 w-56 z-50">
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
                    >{w}</button>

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
                  >Todos</button>
                  {BUG_TYPES.map((type) => {
                    const cfg    = BUG_CONFIGS[type];
                    const active = devBugFilter === type;
                    const color  = bugCssColor(cfg.color);
                    return (
                      <button
                        key={type}
                        onClick={() => $devBugFilter.set(type)}
                        className={[
                          "flex items-center gap-1 px-2 py-1 font-mono text-xs rounded border transition-colors",
                          active ? "bg-white/10 text-white" : "border-gray-600 bg-gray-800 text-gray-300 hover:border-gray-400",
                        ].join(" ")}
                        style={{ borderColor: active ? color : undefined }}
                      >
                        <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
                        {cfg.type}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="border-t border-yellow-500/30 pt-1">
                <p className="text-yellow-400 font-mono text-xs">🏆 Recorde: {highscore.toLocaleString()}</p>
                <button
                  onClick={() => { localStorage.removeItem(HS_KEY); setHighscore(0); }}
                  className="mt-1 text-xs font-mono text-gray-400 hover:text-red-400 transition-colors"
                >Zerar recorde</button>

              </div>
            </div>
          )}
        </div>

        {/* Settings placeholder */}
        <button className="text-gray-500 hover:text-gray-300 text-lg px-1 transition-colors" title="Configurações (em breve)">
          ⚙️
        </button>
      </div>

      {/* ── Main area ── */}
      <div className="flex-1 flex min-h-0">

        {/* Canvas area */}
        <div className="flex-1 relative min-w-0">
          <div ref={hostRef} className="absolute inset-0" />


          {/* Sell button */}
          {!gameOver && !gameWon && (
            <div className="absolute bottom-4 left-4 z-10">
              <button
                onClick={pvbToggleSellMode}
                className={[
                  "font-mono text-xs px-3 py-2 rounded border transition-all",
                  sellMode
                    ? "bg-red-700 border-red-400 text-white shadow-lg shadow-red-900/60"
                    : "bg-black/70 border-red-900/60 text-red-300 hover:border-red-600 hover:bg-red-950/60",
                ].join(" ")}
              >
                🗑️ VENDER (-50 ⚡)
              </button>
              {sellMode && (
                <p className="text-red-400 font-mono text-xs mt-1 text-center">Clique numa planta</p>
              )}
            </div>
          )}

          {/* Game Over */}
          {gameOver && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70">
              <div className="text-center">
                <p className="text-red-400 font-mono font-bold text-5xl">GAME OVER</p>
                <p className="text-white font-mono text-lg mt-4">A torre foi destruída!</p>
                <p className="text-yellow-300 font-mono text-2xl mt-3">⭐ {score.toLocaleString()} pts</p>
                {newRecord && <p className="text-yellow-400 font-mono text-sm mt-1">🏆 Novo recorde!</p>}
                {!newRecord && highscore > 0 && (
                  <p className="text-gray-400 font-mono text-sm mt-1">Recorde: {highscore.toLocaleString()} pts</p>
                )}
                <SubmitStatusLine status={submitStatus} />
                <button
                  onClick={handleRestart}
                  className="mt-6 px-6 py-2 bg-white/20 hover:bg-white/30 text-white font-mono rounded border border-white/40 transition-colors"
                >Jogar Novamente</button>
              </div>
            </div>
          )}

          {/* Win */}
          {gameWon && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70">
              <div className="text-center">
                <p className="text-green-400 font-mono font-bold text-5xl">VOCÊ VENCEU!</p>
                <p className="text-white font-mono text-lg mt-4">Você sobreviveu às {wave} waves!</p>
                <p className="text-yellow-300 font-mono text-2xl mt-3">⭐ {score.toLocaleString()} pts</p>
                {newRecord && <p className="text-yellow-400 font-mono text-sm mt-1">🏆 Novo recorde!</p>}
                {!newRecord && highscore > 0 && (
                  <p className="text-gray-400 font-mono text-sm mt-1">Recorde: {highscore.toLocaleString()} pts</p>
                )}
                <SubmitStatusLine status={submitStatus} />
                <button
                  onClick={handleRestart}
                  className="mt-6 px-6 py-2 bg-white/20 hover:bg-white/30 text-white font-mono rounded border border-white/40 transition-colors"
                >Jogar Novamente</button>
              </div>
            </div>
          )}
        </div>

        {/* ── Right panel — Loja de Plantas ── */}
        <div className="w-64 shrink-0 bg-[#0a1f0a] border-l border-green-900/60 flex flex-col z-10 overflow-hidden">
          {/* Header */}
          <div className="px-3 py-2 border-b border-green-900/50 shrink-0">
            <h2 className="text-green-400 font-mono text-xs tracking-widest uppercase text-center">
              Loja de Plantas
            </h2>
          </div>

          {/* Plant grid */}
          <div className="flex-1 p-2 grid grid-cols-2 gap-2 content-start overflow-y-auto">
            {shopOffers.map((type) => {
              const cfg       = PLANT_CONFIGS[type];
              const inField   = plantsInField[type] ?? 0;
              const cost      = getScaledCost(cfg, inField);
              const isSelected = selectedPlant === type;
              const canAfford  = energy >= cost;
              return (
                <button
                  key={type}
                  onClick={() => $selectedPlant.set(type)}
                  className={[
                    "flex flex-col items-center py-2 px-1 rounded border-2 font-mono text-xs transition-all",
                    isSelected
                      ? "border-yellow-400 bg-yellow-400/10 text-white"
                      : "border-green-900/60 bg-black/30 text-gray-300 hover:border-green-600",
                    !canAfford ? "opacity-45" : "",
                  ].join(" ")}
                >
                  <span className="text-2xl leading-none mb-1">{cfg.emoji}</span>
                  <span className="text-xs font-bold truncate w-full text-center">{cfg.label}</span>
                  <span className={`text-xs tabular-nums ${canAfford ? "text-yellow-300" : "text-gray-500"}`}>
                    {cost} ⚡
                  </span>
                  {inField > 0 && (
                    <span className="text-gray-500 text-xs">({inField}✓)</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Details panel */}
          <div className="shrink-0 border-t border-green-900/50 bg-black/20 p-3 min-h-[110px]">
            {detailCfg ? (
              <>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xl">{detailCfg.emoji}</span>
                  <span className="text-white font-mono text-sm font-bold">{detailCfg.label}</span>
                  {isHovering && (
                    <span className="text-green-500 font-mono text-xs ml-auto">em campo</span>
                  )}
                </div>
                <p className="text-gray-400 font-mono text-xs leading-snug mb-2">{detailCfg.description}</p>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-xs">
                  {detailCfg.rangeTiles > 0 && (
                    <>
                      <span className="text-gray-500">Alcance</span>
                      <span className="text-white">{detailCfg.rangeTiles} tiles</span>
                    </>
                  )}
                  {detailCfg.damage > 0 && (
                    <>
                      <span className="text-gray-500">Dano</span>
                      <span className="text-white">{detailCfg.damage}</span>
                    </>
                  )}
                  {detailCfg.fireRate > 0 && (
                    <>
                      <span className="text-gray-500">Cadência</span>
                      <span className="text-white">{detailCfg.fireRate.toFixed(1)}/s</span>
                    </>
                  )}
                  <span className="text-gray-500">Custo base</span>
                  <span className="text-yellow-300">{detailCfg.cost} ⚡</span>
                </div>
              </>
            ) : (
              <p className="text-gray-600 font-mono text-xs text-center pt-4">
                Selecione uma planta
              </p>
            )}
          </div>

          {/* Start wave button */}
          {!gameOver && !gameWon && (
            <div className="shrink-0 p-3 border-t border-green-900/50">
              {shopPhase ? (
                <button
                  onClick={() => pvbCloseShop()}
                  className="w-full py-2.5 bg-green-700 hover:bg-green-600 active:bg-green-800 text-white font-mono font-bold text-sm rounded border border-green-500 transition-colors"
                >
                  Iniciar Wave {wave} →
                </button>
              ) : (
                <p className="text-green-900 font-mono text-xs text-center">
                  Wave {wave} em andamento
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
