import React, { useCallback, useEffect, useState } from "react";
import { PlantsVsBugsGamePage } from "./PlantsVsBugsGamePage";
import { getPlayerEconomySession } from "../../lib/portal/api";
import { getJwt, getMinigamesApiUrl } from "../../lib/portal/url";
import { decodePortalToken } from "../../lib/portal/decodePortalToken";
import { buildEconomyMetaFromSession } from "../../lib/portal/types";
import { MinigameSessionProvider } from "../../lib/portal/sessionProvider";
import type { BootstrapContext } from "../../lib/portal/types";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; bootstrap: BootstrapContext | null }
  | { status: "error"; message: string };

export const PlantsVsBugsApp: React.FC = () => {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  const load = useCallback(async () => {
    setState({ status: "loading" });

    const jwt    = getJwt();
    const apiUrl = getMinigamesApiUrl();

    if (!jwt || !apiUrl) {
      setState({ status: "ready", bootstrap: null });
      return;
    }

    try {
      const session              = await getPlayerEconomySession({ token: jwt });
      const { farmId, portalId } = decodePortalToken(jwt);

      const bootstrap: BootstrapContext = {
        id:          farmId  ?? 0,
        jwt,
        portalId:    portalId ?? "",
        farm:        session.farm,
        playerEconomy: session.playerEconomy,
        actions:     session.actions,
        economyMeta: buildEconomyMetaFromSession(session),
      };

      setState({ status: "ready", bootstrap });
    } catch (err) {
      setState({
        status:  "error",
        message: err instanceof Error ? err.message : "Erro desconhecido",
      });
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (state.status === "loading") return <LoadingScreen />;
  if (state.status === "error")   return <ErrorScreen message={state.message} onRetry={load} />;

  const game = <PlantsVsBugsGamePage />;
  if (!state.bootstrap) return game;

  return (
    <MinigameSessionProvider bootstrap={state.bootstrap}>
      {game}
    </MinigameSessionProvider>
  );
};

function LoadingScreen() {
  return (
    <div className="fixed inset-0 bg-[#1a3d1a] flex flex-col items-center justify-center gap-4">
      <div className="w-10 h-10 border-2 border-white/20 border-t-white rounded-full animate-spin" />
      <p className="font-mono text-white/70 text-sm">Carregando...</p>
    </div>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="fixed inset-0 bg-[#1a3d1a] flex flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-red-400 text-lg font-bold">Falha ao conectar</p>
      <p className="font-mono text-white/60 text-sm max-w-xs">{message}</p>
      <button
        onClick={onRetry}
        className="mt-2 px-5 py-2 bg-white/20 hover:bg-white/30 text-white font-mono text-sm rounded border border-white/40 transition-colors"
      >
        Tentar novamente
      </button>
    </div>
  );
}
