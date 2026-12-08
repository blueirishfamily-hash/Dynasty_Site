import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { GameResult, TeamScenario } from "@shared/clinchScenarios";

interface ClinchScenarioBoxProps {
  week: number;
  scenario: TeamScenario;
  isMine: boolean;
  nameOf: (rosterId: number) => string;
}

const MAX_SHOWN = 6;

export default function ClinchScenarioBox({ week, scenario, isMine, nameOf }: ClinchScenarioBoxProps) {
  const { rosterId, status, canClinch, clinch, canBeEliminated, eliminate } = scenario;
  const name = isMine ? "Your team" : nameOf(rosterId);

  const words = (r: GameResult) => {
    if (r.winner === rosterId) return `Beat ${nameOf(r.loser)}`;
    if (r.loser === rosterId) return `Lose to ${nameOf(r.winner)}`;
    return `${nameOf(r.winner)} beats ${nameOf(r.loser)}`;
  };

  const list = (intro: string, sets: GameResult[][]) => (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{intro}</p>
      {sets.length === 0 ? (
        <p className="border-t pt-2 text-sm">It takes more than four results going the right way.</p>
      ) : (
        <ul>
          {sets.slice(0, MAX_SHOWN).map((set, i) => (
            <li key={i} className="border-t py-2 text-sm font-semibold">
              {set.map(words).join(", and ")}
            </li>
          ))}
        </ul>
      )}
      {sets.length > MAX_SHOWN && (
        <p className="text-xs text-muted-foreground">Plus {sets.length - MAX_SHOWN} other combinations.</p>
      )}
    </div>
  );

  let tag = "NO CHANGE";
  let tagClass = "text-muted-foreground";
  let title = `${name} cannot clinch or be eliminated this week`;
  if (status === "clinched") {
    [tag, tagClass, title] = ["CLINCHED", "text-primary", `${name} is in the playoffs`];
  } else if (status === "eliminated") {
    [tag, title] = ["ELIMINATED", `${name} is out of the playoffs`];
  } else if (canClinch) {
    [tag, tagClass, title] = ["CAN CLINCH", "text-primary", `${name} can clinch this week`];
  } else if (canBeEliminated) {
    [tag, tagClass, title] = ["ON THE BRINK", "text-chart-4", `${name} could be eliminated this week`];
  }

  return (
    <Card aria-live="polite" data-testid="card-clinch-scenario">
      <CardHeader className="pb-3">
        <p className={`text-xs font-bold ${tagClass}`}>WEEK {week} · {tag}</p>
        <CardTitle className="font-heading text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {canClinch && list("Any one of these clinches a spot:", clinch)}
        {canBeEliminated && list("Any one of these means elimination:", eliminate)}
        <p className="text-xs text-muted-foreground">Counts wins only. Tiebreakers can change this.</p>
      </CardContent>
    </Card>
  );
}
