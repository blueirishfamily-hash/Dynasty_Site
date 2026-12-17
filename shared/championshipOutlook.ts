// Championship outlook for the dashboard: who can still win it all, and how likely each team is to reach the final.
import type { PlayoffSection } from "./playoffReport";

export interface ChampionshipOutlookTeam {
  rosterId: number;
  name: string;
  seed: number;
  /** First-round bye. */
  bye: boolean;
  /** Percent chance to play in the final and to win the title (0-100). */
  reachFinal: number;
  title: number;
}

export interface ChampionshipOutlook {
  /** False until the playoffs start (or when there is no playoff data yet). */
  active: boolean;
  stageLabel?: string;
  kind?: PlayoffSection["kind"];
  playoffTeams?: number;
  /** Teams still alive, best title odds first. Eliminated teams are not listed. */
  teams: ChampionshipOutlookTeam[];
  /** Set once one team's title odds reach 100%. */
  champion?: { rosterId: number; name: string } | null;
}

export function summarizeChampionshipOutlook(
  section: PlayoffSection | null | undefined,
  playoffTeams: number,
): ChampionshipOutlook {
  if (!section) return { active: false, teams: [] };
  const teams = section.odds
    .map(o => ({
      rosterId: o.team.rosterId,
      name: o.team.name,
      seed: o.team.seed,
      bye: o.bye,
      reachFinal: o.final,
      title: o.title,
    }))
    .sort((a, b) => b.title - a.title || a.seed - b.seed);
  const champ = teams.find(t => t.title >= 99.95);
  return {
    active: true,
    stageLabel: section.stageLabel,
    kind: section.kind,
    playoffTeams,
    teams,
    champion: champ ? { rosterId: champ.rosterId, name: champ.name } : null,
  };
}
