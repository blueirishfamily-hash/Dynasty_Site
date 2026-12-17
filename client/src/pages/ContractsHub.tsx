import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useSleeper } from "@/lib/sleeper-context";
import { PlayerDetailSheet, type PlayerCardTarget } from "@/components/contracts/PlayerDetailSheet";
import { TeamAllowancePanel } from "@/components/contracts-hub/TeamAllowances";
import { PendingContractActionsPanel, type DraftCapitalEstimate } from "@/components/contracts-hub/PendingContractActions";
import { usePendingTags, pendingSalaryEffects, type PendingTag } from "@/components/contracts-hub/pendingContracts";
import { useContractPhase, phaseAllowsTab } from "@/hooks/useContractPhase";
import { CommissionerRosterTools } from "@/components/contracts-hub/CommissionerEdit";
import { TestModeBar } from "@/components/contracts-hub/TestModeBar";
import { SeasonCalendarBar } from "@/components/contracts-hub/SeasonCalendarTab";
import { FreeAgencyBiddingTab, usePositionRanks } from "@/components/contracts-hub/FreeAgencyBiddingTab";
import { RoundWinsTab } from "@/components/contracts-hub/RoundWinsTab";
import { FreeAgencyRecapTab, type DraftCapitalData } from "@/components/contracts-hub/FreeAgencyRecapTab";
import { RfaMatchTab } from "@/components/contracts-hub/RfaMatchTab";
import { ContractMoveAlerts } from "@/components/contracts-hub/ContractMoves";
import { NotOpenYet } from "@/components/contracts-hub/NotOpenYet";
import {
  isOffseasonPhase,
  PHASE_LABELS,
  formatPhaseDate,
  type LeaguePhaseId,
  type PhaseConfigEntry,
} from "@shared/contractRules";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from "recharts";
import {
  FileText,
  Shield,
  Users,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calendar,
  Star,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Search,
  ChevronDown,
  ChevronUp,
  Loader2,
  Building2,
  ArrowUpDown,
  Tag,
  Zap,
  Clock,
  Filter,
  RefreshCw,
  BarChart2,
  Gavel,
  Handshake,
  Trophy,
} from "lucide-react";
import { useIsCommissioner } from "@/lib/commissioner";
import { useLeagueRules } from "@/lib/leagueRules";
import { activePhases } from "@shared/leagueRules";

// ─── Constants ────────────────────────────────────────────────────────────────

const positionColors: Record<string, string> = {
  QB: "bg-rose-500 text-white",
  RB: "bg-emerald-500 text-white",
  WR: "bg-blue-500 text-white",
  TE: "bg-orange-500 text-white",
  K: "bg-purple-500 text-white",
  DEF: "bg-slate-500 text-white",
};

const positionBadgeVariant: Record<string, string> = {
  QB: "bg-rose-500/15 text-rose-600 border-rose-500/30",
  RB: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  WR: "bg-blue-500/15 text-blue-600 border-blue-500/30",
  TE: "bg-orange-500/15 text-orange-600 border-orange-500/30",
  K: "bg-purple-500/15 text-purple-600 border-purple-500/30",
  DEF: "bg-slate-500/15 text-slate-600 border-slate-500/30",
};

const EXTENSION_TYPES = [
  { value: 1, label: "1-Year (1.2× salary)" },
  { value: 2, label: "2-Year (1.5× salary)" },
  { value: 3, label: "3-Year (1.8× salary)" },
  { value: 4, label: "4-Year (2.0× salary)" },
];

// ─── Types ────────────────────────────────────────────────────────────────────

interface SleeperPlayer {
  id: string;
  name: string;
  position: string;
  team: string | null;
  age?: number;
  yearsExp?: number;
  status?: string;
  injuryStatus?: string | null;
}

interface RosterPlayer {
  id: string;
  name: string;
  position: string;
  team: string;
  seasonPoints: number;
  weeklyAvg: number;
  gamesStarted: number;
  age: number | null;
  yearsExp: number | null;
}

interface AllRosterEntry {
  rosterId: number;
  ownerId: string;
  teamName: string;
  teamInitials: string;
  teamAvatar: string | null;
  players: RosterPlayer[];
}

interface DbPlayerContract {
  id: string;
  leagueId: string;
  rosterId: number;
  playerId: string;
  salaries: string;
  franchiseTagUsed: number;
  franchiseTagYear: number | null;
  originalContractYears: number;
  isRookieContract: number;
  extensionApplied: number;
  extensionYear: number | null;
  extensionSalary: number | null;
  hasBeenExtended: number;
  hasBeenFranchiseTagged: number;
  fifthYearOption: string | null;
  isOnIr: number;
}

interface ParsedContract extends DbPlayerContract {
  parsedSalaries: Record<number, number>;
  contractThrough: number | null;
}

interface DbDeadCapEntry {
  id: string;
  rosterId: number;
  playerId: string;
  playerName: string;
  playerPosition: string;
  deadCapSalaries: string;
}

interface TeamExtension {
  id: string;
  rosterId: number;
  season: number;
  playerId: string;
  playerName: string;
  extensionSalary: number;
  extensionSalary2?: number | null;
  extensionYear: number;
  extensionType: number;
  isRookieExtension?: number;
  status: string;
}

interface TeamCapSummary {
  rosterId: number;
  teamName: string;
  ownerName: string;
  avatar: string | null;
  capUsed: number;
  deadCapTotal: number;
  available: number;
  expiringValue: number;
  expiringCount: number;
  committedFuture: number;
  contractCount: number;
  franchiseTagsUsed: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseSalaries(raw: string | Record<string, number>): Record<number, number> {
  try {
    const obj = typeof raw === "string" ? JSON.parse(raw || "{}") : raw;
    const result: Record<number, number> = {};
    for (const [year, val] of Object.entries(obj)) {
      const y = Number(year);
      if (!isNaN(y)) result[y] = (Number(val) || 0) / 10;
    }
    return result;
  } catch {
    return {};
  }
}

function getContractThrough(salaries: Record<number, number>): number | null {
  const years = Object.entries(salaries)
    .filter(([, v]) => v > 0)
    .map(([y]) => Number(y));
  return years.length > 0 ? Math.max(...years) : null;
}

function formatMoney(val: number): string {
  return `$${val.toFixed(1)}`;
}

function getInitials(name: string): string {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

function PosBadge({ pos }: { pos: string }) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold border ${positionBadgeVariant[pos] || "bg-muted text-muted-foreground border-border"}`}
    >
      {pos}
    </span>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  highlight,
  progress,
  progressMax,
  progressColor,
  progressDead = 0,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ElementType;
  highlight?: boolean;
  progress?: number;
  progressMax?: number;
  progressColor?: string;
  /** Part of `progress` that is dead cap, drawn as a red segment. */
  progressDead?: number;
}) {
  return (
    <Card className={`${highlight ? "border-amber-500/50 bg-amber-500/5" : ""}`}>
      <CardContent className="pt-4 pb-3">
        <div className="flex items-start justify-between mb-1">
          <span className="text-xs text-muted-foreground uppercase tracking-wide font-medium">{label}</span>
          {Icon && <Icon className="w-4 h-4 text-muted-foreground/60" />}
        </div>
        <div className={`text-2xl font-bold font-heading ${highlight ? "text-amber-500" : ""}`}>{value}</div>
        {sub && <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>}
        {progress !== undefined && progressMax !== undefined && (
          <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden flex">
            <div
              className="h-full transition-all"
              style={{
                width: `${Math.min(100, (Math.max(0, progress - progressDead) / progressMax) * 100)}%`,
                backgroundColor: progressColor || "hsl(var(--primary))",
              }}
            />
            {progressDead > 0 && (
              <div className="h-full bg-red-500" style={{ width: `${Math.min(100, (progressDead / progressMax) * 100)}%` }} />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({
  selectedRosterId,
  setSelectedRosterId,
  allRosters,
  parsedContracts,
  deadCapEntries,
  currentYear,
  playerMap,
  onOpenPlayer,
  currentPhase,
  ppgMinGames,
  rfaPlayerIds,
  onGoRosterSalaries,
  pendingExtensions,
  pendingTags,
}: {
  selectedRosterId: number | null;
  setSelectedRosterId: (id: number) => void;
  allRosters: AllRosterEntry[];
  parsedContracts: ParsedContract[];
  deadCapEntries: DbDeadCapEntry[];
  currentYear: number;
  playerMap: Record<string, SleeperPlayer>;
  onOpenPlayer: (playerId: string, rosterId: number, contract: ParsedContract | null) => void;
  currentPhase: LeaguePhaseId;
  ppgMinGames: number;
  rfaPlayerIds: Set<string>;
  onGoRosterSalaries: () => void;
  pendingExtensions: TeamExtension[];
  pendingTags: PendingTag[];
}) {
  const leagueRules = useLeagueRules();
  const tagTopSalaries = useLeagueRules().franchiseTag.topSalaries;
  const TOTAL_CAP = useLeagueRules().salaryCap;
  const [productiveMode, setProductiveMode] = useState<"total" | "ppg">("total");

  const teamEntry = allRosters.find(r => r.rosterId === selectedRosterId);
  const teamContracts = parsedContracts.filter(c => c.rosterId === selectedRosterId);
  const teamDeadCap = deadCapEntries.filter(dc => dc.rosterId === selectedRosterId);

  const deadCapCurrentYear = useMemo(() => {
    return teamDeadCap.reduce((sum, dc) => {
      try {
        const sal = JSON.parse(dc.deadCapSalaries || "{}");
        return sum + (Number(sal[String(currentYear)]) || 0) / 10;
      } catch {
        return sum;
      }
    }, 0);
  }, [teamDeadCap, currentYear]);

  const capUsedFromContracts = useMemo(
    () => teamContracts.reduce((sum, c) => sum + (c.parsedSalaries[currentYear] || 0), 0),
    [teamContracts, currentYear]
  );
  const capUsed = capUsedFromContracts + deadCapCurrentYear;
  const capSpace = Math.max(0, TOTAL_CAP - capUsed);

  const expiringContracts = teamContracts.filter(c => c.contractThrough === currentYear);
  const expiringValue = expiringContracts.reduce((sum, c) => sum + (c.parsedSalaries[currentYear] || 0), 0);

  const futureYears = [currentYear + 1, currentYear + 2, currentYear + 3];
  const committedFuture = teamContracts.reduce((sum, c) => {
    return sum + futureYears.reduce((s, y) => s + (c.parsedSalaries[y] || 0), 0);
  }, 0);
  const committedFutureSeasons = futureYears.filter(y =>
    teamContracts.some(c => (c.parsedSalaries[y] || 0) > 0)
  ).length;

  // Performance data lookup
  const perfMap = useMemo(() => {
    const map: Record<string, RosterPlayer> = {};
    if (teamEntry) {
      for (const p of teamEntry.players) {
        map[p.id] = p;
      }
    }
    return map;
  }, [teamEntry]);

  // Most expensive: by current year salary
  const mostExpensive = useMemo(() => {
    return [...teamContracts]
      .filter(c => (c.parsedSalaries[currentYear] || 0) > 0)
      .sort((a, b) => (b.parsedSalaries[currentYear] || 0) - (a.parsedSalaries[currentYear] || 0))
      .slice(0, 5)
      .map(c => ({
        playerId: c.playerId,
        salary: c.parsedSalaries[currentYear] || 0,
        contractThrough: c.contractThrough,
        player: perfMap[c.playerId] ?? (playerMap[c.playerId] as unknown as RosterPlayer | undefined),
      }));
  }, [teamContracts, currentYear, perfMap, playerMap]);

  // Most productive: by season points (or ppg)
  const mostProductive = useMemo(() => {
    const players = teamEntry?.players || [];
    const withSalary = players
      .map(p => {
        const contract = teamContracts.find(c => c.playerId === p.id);
        const salary = contract?.parsedSalaries[currentYear] || 0;
        const pts = productiveMode === "ppg" ? p.weeklyAvg : p.seasonPoints;
        return { ...p, salary, pts, dollarPerPt: salary > 0 && p.seasonPoints > 0 ? p.seasonPoints / salary : 0 };
      })
      .filter(p => {
        if (p.pts <= 0) return false;
        if (productiveMode === "ppg" && (p.gamesStarted || 0) < ppgMinGames) return false;
        return true;
      })
      .sort((a, b) => b.pts - a.pts)
      .slice(0, 5);
    return withSalary;
  }, [teamEntry, teamContracts, currentYear, productiveMode, ppgMinGames]);

  // Upcoming free agents
  const upcomingFAs = useMemo(() => {
    return expiringContracts.map(c => {
      const player = perfMap[c.playerId] ?? (playerMap[c.playerId] as unknown as RosterPlayer | undefined);
      return {
        ...c,
        player,
        isFranchiseTagEligible: c.hasBeenFranchiseTagged === 0,
        isExtensionEligible: c.hasBeenExtended === 0 && c.contractThrough === currentYear,
      };
    });
  }, [expiringContracts, perfMap, playerMap]);

  // Salary commitments chart. Contracts that are applied but not yet submitted are stacked in blue.
  const commitmentYears = [currentYear, currentYear + 1, currentYear + 2, currentYear + 3];
  const pendingEffects = useMemo(
    () =>
      selectedRosterId == null
        ? { added: {} as Record<number, number>, replaced: {} as Record<number, number> }
        : pendingSalaryEffects(
            selectedRosterId,
            pendingExtensions,
            pendingTags,
            parsedContracts,
            currentYear,
            id => playerMap[id]?.position,
            tagTopSalaries,
          ),
    [selectedRosterId, pendingExtensions, pendingTags, parsedContracts, currentYear, playerMap, tagTopSalaries],
  );
  const salaryCommitmentsData = commitmentYears.map(year => {
    const pending = pendingEffects.added[year] || 0;
    const committed = Math.max(
      0,
      teamContracts.reduce((sum, c) => sum + (c.parsedSalaries[year] || 0), 0) - (pendingEffects.replaced[year] || 0),
    );
    const dead = teamDeadCap.reduce((sum, dc) => {
      try {
        return sum + (Number(JSON.parse(dc.deadCapSalaries || "{}")[String(year)]) || 0) / 10;
      } catch {
        return sum;
      }
    }, 0);
    return {
      year: String(year),
      committed: Math.round(committed * 10) / 10,
      pending: Math.round(pending * 10) / 10,
      deadCap: Math.round(dead * 10) / 10,
      space: Math.round(Math.max(0, TOTAL_CAP - committed - pending - dead) * 10) / 10,
    };
  });
  const hasPendingContracts = salaryCommitmentsData.some(d => d.pending > 0);
  const hasDeadCap = salaryCommitmentsData.some(d => d.deadCap > 0);

  // Spend by position
  const positions = ["QB", "RB", "WR", "TE", "K", "DEF"];
  const teamSpendByPos = useMemo(() => {
    const spend: Record<string, number> = {};
    for (const c of teamContracts) {
      const player = perfMap[c.playerId] ?? playerMap[c.playerId];
      if (!player) continue;
      const pos = player.position;
      if (!positions.includes(pos)) continue;
      spend[pos] = (spend[pos] || 0) + (c.parsedSalaries[currentYear] || 0);
    }
    return spend;
  }, [teamContracts, perfMap, playerMap, currentYear]);

  // League avg by position
  const leagueAvgByPos = useMemo(() => {
    const totals: Record<string, number> = {};
    const counts: Record<string, number> = {};
    for (const roster of allRosters) {
      const rContracts = parsedContracts.filter(c => c.rosterId === roster.rosterId);
      const perfByPlayer: Record<string, string> = {};
      for (const p of roster.players) {
        perfByPlayer[p.id] = p.position;
      }
      for (const c of rContracts) {
        const pos = perfByPlayer[c.playerId];
        if (!pos || !positions.includes(pos)) continue;
        totals[pos] = (totals[pos] || 0) + (c.parsedSalaries[currentYear] || 0);
        counts[pos] = (counts[pos] || 0) + 1;
      }
    }
    const avgs: Record<string, number> = {};
    for (const pos of positions) {
      const rosterCount = allRosters.length || 1;
      avgs[pos] = Math.round(((totals[pos] || 0) / rosterCount) * 10) / 10;
    }
    return avgs;
  }, [allRosters, parsedContracts, currentYear]);

  const positionChartData = positions.map(pos => ({
    pos,
    team: Math.round((teamSpendByPos[pos] || 0) * 10) / 10,
    leagueAvg: leagueAvgByPos[pos] || 0,
  }));

  if (!teamEntry) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        <div className="text-center">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>Select a team to view their contract dashboard</p>
        </div>
      </div>
    );
  }

  const ownerLine = teamEntry?.ownerId ? `Owner ${teamEntry.ownerId.slice(0, 8)}…` : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div>
          <p className="font-semibold">{teamEntry?.teamName}</p>
          <p className="text-xs text-muted-foreground">{ownerLine} · Phase: {PHASE_LABELS[currentPhase]}</p>
        </div>
        <Badge variant="outline">{currentYear} Season</Badge>
      </div>
      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label={`${currentYear} Cap Used`}
          value={`${formatMoney(capUsed)} / $${TOTAL_CAP}`}
          sub={`$${capSpace.toFixed(1)} remaining`}
          icon={DollarSign}
          progress={capUsed}
          progressMax={TOTAL_CAP}
          progressDead={deadCapCurrentYear}
          progressColor={capUsed / TOTAL_CAP > 0.9 ? "#ea580c" : capUsed / TOTAL_CAP > 0.75 ? "#f59e0b" : "#22c55e"}
        />
        <StatCard
          label="Cap Space"
          value={formatMoney(capSpace)}
          sub={`League avg $${Math.round((allRosters.reduce((s, r) => {
            const used = parsedContracts.filter(c => c.rosterId === r.rosterId).reduce((ss, c) => ss + (c.parsedSalaries[currentYear] || 0), 0);
            return s + (TOTAL_CAP - used);
          }, 0) / (allRosters.length || 1)) * 10) / 10}`}
          icon={TrendingUp}
          highlight={capSpace > 50}
        />
        <StatCard
          label={`Expiring After ${currentYear}`}
          value={formatMoney(expiringValue)}
          sub={`${expiringContracts.length} player${expiringContracts.length !== 1 ? "s" : ""}`}
          icon={Clock}
        />
        <StatCard
          label={`Committed ${currentYear + 1}–${currentYear + 3}`}
          value={formatMoney(committedFuture)}
          sub={`across ${committedFutureSeasons} future season${committedFutureSeasons !== 1 ? "s" : ""}`}
          icon={Calendar}
        />
      </div>

      {/* Most Expensive + Most Productive */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Most Expensive */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-heading uppercase tracking-wide">Most Expensive</CardTitle>
              <Button variant="link" className="h-auto p-0 text-xs" onClick={onGoRosterSalaries}>Full roster salaries</Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead className="w-8">#</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead className="w-10">Pos</TableHead>
                  <TableHead className="w-16">Thru</TableHead>
                  <TableHead className="text-right w-20">Salary</TableHead>
                  <TableHead className="text-right w-16">% Cap</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mostExpensive.map((row, i) => {
                  const contract = parsedContracts.find(c => c.playerId === row.playerId && c.rosterId === selectedRosterId) ?? null;
                  return (
                  <TableRow
                    key={row.playerId}
                    className="text-sm cursor-pointer hover:bg-muted/60 transition-colors"
                    onClick={() => onOpenPlayer(row.playerId, selectedRosterId ?? 0, contract)}
                  >
                    <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="w-6 h-6">
                          <AvatarImage
                            src={`https://sleepercdn.com/content/nfl/players/${row.playerId}.jpg`}
                            className="object-cover"
                          />
                          <AvatarFallback className="text-[9px]">
                            {row.player?.name ? getInitials(row.player.name) : "?"}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium truncate max-w-[120px]">
                          {row.player?.name || `Player ${row.playerId.slice(0, 6)}`}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell><PosBadge pos={row.player?.position || "?"} /></TableCell>
                    <TableCell className="text-muted-foreground text-xs">{row.contractThrough || "—"}</TableCell>
                    <TableCell className="text-right font-semibold">{formatMoney(row.salary)}</TableCell>
                    <TableCell className="text-right text-muted-foreground text-xs">
                      {((row.salary / TOTAL_CAP) * 100).toFixed(1)}%
                    </TableCell>
                  </TableRow>
                  );
                })}
                {mostExpensive.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-6 text-sm">
                      No contracts found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Most Productive */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-heading uppercase tracking-wide">Most Productive</CardTitle>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant={productiveMode === "total" ? "default" : "ghost"}
                  className="h-6 px-2 text-xs"
                  onClick={() => setProductiveMode("total")}
                >
                  Total pts
                </Button>
                <Button
                  size="sm"
                  variant={productiveMode === "ppg" ? "default" : "ghost"}
                  className="h-6 px-2 text-xs"
                  onClick={() => setProductiveMode("ppg")}
                >
                  Pts/game
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead className="w-8">#</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead className="w-10">Pos</TableHead>
                  <TableHead className="text-right w-14">GP</TableHead>
                  <TableHead className="text-right w-20">{productiveMode === "ppg" ? "PPG" : "Pts"}</TableHead>
                  <TableHead className="text-right w-16">Pt/$</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mostProductive.map((row, i) => {
                  const contract = parsedContracts.find(c => c.playerId === row.id && c.rosterId === selectedRosterId) ?? null;
                  return (
                  <TableRow
                    key={row.id}
                    className="text-sm cursor-pointer hover:bg-muted/60 transition-colors"
                    onClick={() => onOpenPlayer(row.id, selectedRosterId ?? 0, contract)}
                  >
                    <TableCell className="text-muted-foreground font-mono text-xs">{i + 1}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="w-6 h-6">
                          <AvatarImage
                            src={`https://sleepercdn.com/content/nfl/players/${row.id}.jpg`}
                            className="object-cover"
                          />
                          <AvatarFallback className="text-[9px]">{getInitials(row.name)}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium truncate max-w-[120px]">{row.name}</span>
                      </div>
                    </TableCell>
                    <TableCell><PosBadge pos={row.position} /></TableCell>
                    <TableCell className="text-right text-muted-foreground text-xs">{row.gamesStarted}</TableCell>
                    <TableCell className="text-right font-semibold">{row.pts.toFixed(1)}</TableCell>
                    <TableCell className="text-right text-muted-foreground text-xs">
                      {row.dollarPerPt > 0 ? row.dollarPerPt.toFixed(2) : "—"}
                    </TableCell>
                  </TableRow>
                  );
                })}
                {mostProductive.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-6 text-sm">
                      No performance data found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <p className="text-[10px] text-muted-foreground px-4 py-2 border-t">
              {productiveMode === "ppg"
                ? `PPG requires ≥${ppgMinGames} games started (configurable). Pt/$ uses season total points.`
                : `Season-to-date fantasy points (PPR). Pt/$ = total points ÷ ${currentYear} salary ($M).`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming Free Agents */}
      {upcomingFAs.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-heading uppercase tracking-wide">Upcoming Free Agents</CardTitle>
              <span className="text-xs text-muted-foreground">
                Contracts ending after {currentYear} · {formatMoney(expiringValue)} coming off the books
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {upcomingFAs.map(fa => (
                <div
                  key={fa.playerId}
                  className="rounded-lg border border-border bg-card/50 p-3 cursor-pointer hover:border-primary/50 hover:bg-muted/40 transition-colors"
                  onClick={() => onOpenPlayer(fa.playerId, selectedRosterId ?? 0, fa)}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Avatar className="w-8 h-8">
                      <AvatarImage
                        src={`https://sleepercdn.com/content/nfl/players/${fa.playerId}.jpg`}
                        className="object-cover"
                      />
                      <AvatarFallback className="text-xs">
                        {fa.player?.name ? getInitials(fa.player.name) : "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-xs truncate">
                        {fa.player?.name || `Player ${fa.playerId.slice(0, 6)}`}
                      </p>
                      <PosBadge pos={fa.player?.position || "?"} />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px] text-muted-foreground mb-2">
                    <div>
                      <div className="font-semibold text-foreground">{formatMoney(fa.parsedSalaries[currentYear] || 0)}</div>
                      <div>Salary</div>
                    </div>
                    <div>
                      <div className="font-semibold text-foreground">{fa.player?.age ?? "—"}</div>
                      <div>Age</div>
                    </div>
                    <div>
                      <div className="font-semibold text-foreground">{fa.player?.weeklyAvg?.toFixed(1) ?? "—"}</div>
                      <div>PPG</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {fa.isFranchiseTagEligible && (
                      <Badge variant="outline" className="text-[9px] px-1 py-0 border-amber-500/50 text-amber-600">
                        Tag Eligible
                      </Badge>
                    )}
                    {fa.isExtensionEligible && (
                      <Badge variant="outline" className="text-[9px] px-1 py-0 border-blue-500/50 text-blue-600">
                        Ext. Window
                      </Badge>
                    )}
                    {fa.isRookieContract === 1 && (
                      <span className="text-[9px] text-muted-foreground block mt-1">
                        {!leagueRules.rfaEnabled
                          ? "Rookie deal ending"
                          : rfaPlayerIds.has(fa.playerId)
                            ? "Designated RFA"
                            : "Rookie deal ending · can be your 1 RFA"}
                      </span>
                    )}
                    {fa.isFranchiseTagEligible && !fa.isRookieContract && (
                      <span className="text-[9px] text-muted-foreground block mt-1">Tag eligible</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Salary Commitments */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-heading uppercase tracking-wide">Salary Commitments</CardTitle>
              <span className="text-xs text-muted-foreground">Next 4 seasons · cap ${TOTAL_CAP}</span>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={salaryCommitmentsData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, TOTAL_CAP]} />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `$${value.toFixed(1)}`,
                    name === "committed" ? "Committed" : name === "pending" ? "Pending submission" : name === "deadCap" ? "Dead Cap" : "Cap Space",
                  ]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "11px",
                  }}
                />
                <ReferenceLine y={TOTAL_CAP} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: `Cap $${TOTAL_CAP}`, position: "right", fontSize: 10, fill: "#f59e0b" }} />
                <Bar dataKey="committed" fill="#f59e0b" name="committed" stackId="a">
                  {salaryCommitmentsData.map((entry, i) => (
                    <Cell key={i} fill={(entry.committed + entry.pending + entry.deadCap) / TOTAL_CAP > 0.9 ? "#ea580c" : "#f59e0b"} />
                  ))}
                </Bar>
                <Bar dataKey="pending" fill="#3b82f6" name="pending" stackId="a" />
                <Bar dataKey="deadCap" fill="#ef4444" radius={[3, 3, 0, 0]} name="deadCap" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-4 gap-1 text-center text-[10px] text-muted-foreground mt-1">
              {salaryCommitmentsData.map(d => (
                <div key={d.year}>
                  <span className="text-foreground font-medium">${d.space.toFixed(0)}</span> cap space
                  {d.pending > 0 && <div className="text-blue-500">incl. ${d.pending.toFixed(1)} pending</div>}
                </div>
              ))}
            </div>
            {(hasPendingContracts || hasDeadCap) && (
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground mt-2">
                {hasPendingContracts && (
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-500" />
                    Applied, not yet submitted
                  </span>
                )}
                {hasDeadCap && (
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-500" />
                    Dead cap
                  </span>
                )}
              </div>
            )}
            <table className="sr-only">
              <caption>Salary commitments by season</caption>
              <thead><tr><th>Year</th><th>Committed</th><th>Pending submission</th><th>Dead cap</th><th>Space</th></tr></thead>
              <tbody>
                {salaryCommitmentsData.map(d => (
                  <tr key={d.year}><td>{d.year}</td><td>{d.committed}</td><td>{d.pending}</td><td>{d.deadCap}</td><td>{d.space}</td></tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Spend by Position */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-heading uppercase tracking-wide">Spend by Position</CardTitle>
              <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full inline-block bg-amber-500" /> Team</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full inline-block bg-blue-400/60" /> League avg</span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart
                layout="vertical"
                data={positionChartData}
                margin={{ top: 5, right: 60, left: 10, bottom: 5 }}
                barCategoryGap="20%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} domain={[0, 100]} />
                <YAxis type="category" dataKey="pos" tick={{ fontSize: 11 }} width={30} />
                <Tooltip
                  formatter={(v: number, name: string) => [`$${v.toFixed(1)}`, name === "team" ? "This Team" : "League Avg"]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "11px",
                  }}
                />
                <Bar dataKey="team" fill="#f59e0b" radius={[0, 3, 3, 0]} name="team" />
                <Bar dataKey="leagueAvg" fill="rgba(96,165,250,0.5)" radius={[0, 3, 3, 0]} name="leagueAvg" />
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-3 space-y-1 text-[10px]">
              {positionChartData.map(row => {
                const diff = row.team - row.leagueAvg;
                return (
                  <div key={row.pos} className="flex justify-between text-muted-foreground">
                    <span>{row.pos}</span>
                    <span>Team ${row.team.toFixed(1)} · Avg ${row.leagueAvg.toFixed(1)} · <span className={diff >= 0 ? "text-amber-600" : "text-emerald-600"}>{diff >= 0 ? "+" : ""}{diff.toFixed(1)}</span></span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Team contracts pop-up (League Cap) ───────────────────────────────────────

/** A read-only look at one team's contracts, opened from the League Cap page. Anyone can open any team here. */
function TeamContractsDialog({
  rosterId,
  allRosters,
  parsedContracts,
  deadCapEntries,
  currentYear,
  playerMap,
  onClose,
  onOpenPlayer,
  onOpenOverview,
}: {
  rosterId: number | null;
  allRosters: AllRosterEntry[];
  parsedContracts: ParsedContract[];
  deadCapEntries: DbDeadCapEntry[];
  currentYear: number;
  playerMap: Record<string, SleeperPlayer>;
  onClose: () => void;
  onOpenPlayer: (playerId: string, rosterId: number, contract: ParsedContract | null) => void;
  /** Commissioner only: jump to this team's Team Overview. */
  onOpenOverview?: (rosterId: number) => void;
}) {
  const TOTAL_CAP = useLeagueRules().salaryCap;
  const roster = allRosters.find(r => r.rosterId === rosterId) ?? null;
  const years = [currentYear, currentYear + 1, currentYear + 2, currentYear + 3];

  const { rows, dead, totals } = useMemo(() => {
    if (rosterId == null) return { rows: [] as ParsedContract[], dead: [] as { name: string; pos: string; byYear: Record<number, number> }[], totals: {} as Record<number, number> };
    const rows = parsedContracts
      .filter(c => c.rosterId === rosterId && Object.entries(c.parsedSalaries).some(([y, v]) => Number(y) >= currentYear && v > 0))
      .sort((a, b) => (b.parsedSalaries[currentYear] || 0) - (a.parsedSalaries[currentYear] || 0));
    const dead = deadCapEntries
      .filter(d => d.rosterId === rosterId)
      .map(d => {
        const byYear: Record<number, number> = {};
        try {
          for (const [y, v] of Object.entries(JSON.parse(d.deadCapSalaries || "{}"))) byYear[Number(y)] = (Number(v) || 0) / 10;
        } catch { /* */ }
        return { name: d.playerName, pos: d.playerPosition, byYear };
      })
      .filter(d => years.some(y => (d.byYear[y] || 0) > 0));
    const totals: Record<number, number> = {};
    for (const y of years) {
      totals[y] = rows.reduce((s, c) => s + (c.parsedSalaries[y] || 0), 0) + dead.reduce((s, d) => s + (d.byYear[y] || 0), 0);
    }
    return { rows, dead, totals };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterId, parsedContracts, deadCapEntries, currentYear]);

  const cell = (v: number | undefined) =>
    v && v > 0 ? <span className="font-medium">{formatMoney(v)}</span> : <span className="text-muted-foreground">—</span>;

  return (
    <Dialog open={rosterId != null} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col gap-3 p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-0">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              {roster?.teamAvatar && <AvatarImage src={roster.teamAvatar} className="object-cover" />}
              <AvatarFallback className="text-xs">{roster?.teamInitials ?? "?"}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate">{roster?.teamName ?? "Team"}</DialogTitle>
              <p className="text-xs text-muted-foreground">Contracts · {rows.length} players</p>
            </div>
            {onOpenOverview && rosterId != null && (
              <Button variant="outline" size="sm" className="mr-6" onClick={() => { onClose(); onOpenOverview(rosterId); }}>
                Open team overview
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="grid grid-cols-4 gap-2 px-5">
          {years.map(y => (
            <div key={y} className="rounded-lg border border-border/60 p-2 text-center">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{y}{y === currentYear ? " (now)" : ""}</div>
              <div className="text-sm font-semibold tabular-nums">{formatMoney(totals[y] || 0)}</div>
              <div className="text-[10px] text-muted-foreground">{formatMoney(Math.max(TOTAL_CAP - (totals[y] || 0), 0))} space</div>
            </div>
          ))}
        </div>

        <div className="overflow-y-auto px-2 pb-4">
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead>Player</TableHead>
                <TableHead className="w-10">Pos</TableHead>
                {years.map(y => <TableHead key={y} className="text-right w-16">{y}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(c => {
                const p = playerMap[c.playerId];
                const name = p?.name ?? roster?.players.find(rp => rp.id === c.playerId)?.name ?? `Player ${c.playerId.slice(0, 6)}`;
                return (
                  <TableRow
                    key={c.playerId}
                    className="text-sm cursor-pointer hover:bg-muted/60"
                    onClick={() => { onClose(); onOpenPlayer(c.playerId, c.rosterId, c); }}
                  >
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="w-6 h-6">
                          <AvatarImage src={`https://sleepercdn.com/content/nfl/players/${c.playerId}.jpg`} className="object-cover" />
                          <AvatarFallback className="text-[9px]">{getInitials(name)}</AvatarFallback>
                        </Avatar>
                        <span className="truncate max-w-[150px] font-medium">{name}</span>
                        {c.isRookieContract === 1 && <Badge variant="outline" className="text-[9px] px-1 py-0">Rookie</Badge>}
                        {c.hasBeenFranchiseTagged === 1 && <Badge variant="outline" className="text-[9px] px-1 py-0">Tagged</Badge>}
                        {c.hasBeenExtended === 1 && <Badge variant="outline" className="text-[9px] px-1 py-0">Ext</Badge>}
                      </div>
                    </TableCell>
                    <TableCell><PosBadge pos={p?.position || "?"} /></TableCell>
                    {years.map(y => <TableCell key={y} className="text-right text-xs tabular-nums">{cell(c.parsedSalaries[y])}</TableCell>)}
                  </TableRow>
                );
              })}
              {dead.map((d, i) => (
                <TableRow key={`dead-${i}`} className="text-sm bg-red-500/5">
                  <TableCell>
                    <span className="font-medium text-red-600">{d.name}</span>
                    <span className="ml-2 text-[10px] uppercase tracking-wide text-red-600/80">Dead cap</span>
                  </TableCell>
                  <TableCell><PosBadge pos={d.pos || "?"} /></TableCell>
                  {years.map(y => <TableCell key={y} className="text-right text-xs tabular-nums text-red-600">{d.byYear[y] ? formatMoney(d.byYear[y]) : "—"}</TableCell>)}
                </TableRow>
              ))}
              {rows.length === 0 && dead.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-6">No contracts</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Expiring Contracts Tab ───────────────────────────────────────────────────

/** Every player in the last year of his contract, across the league. Opens the player card on click. */
function ExpiringContractsTab({
  allRosters,
  parsedContracts,
  playerMap,
  currentYear,
  myRosterId,
  leagueId,
  onOpenPlayer,
}: {
  allRosters: AllRosterEntry[];
  parsedContracts: ParsedContract[];
  playerMap: Record<string, SleeperPlayer>;
  currentYear: number;
  myRosterId: number | null;
  leagueId: string;
  onOpenPlayer: (playerId: string, rosterId: number, contract: ParsedContract | null) => void;
}) {
  const [pos, setPos] = useState("ALL");
  const [team, setTeam] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"salary" | "rank">("salary");

  // Same position rank as the Free Agency tab: fantasy points over the last two seasons among every NFL player at the position.
  const { production, ranks: posRanks } = usePositionRanks(leagueId, playerMap);
  // Same colors as the Free Agency tab: top 12 green, 13 to 24 normal, the rest muted.
  const rankTone = (r: number) => (r <= 12 ? "text-emerald-400" : r <= 24 ? "" : "text-muted-foreground");
  const rankOf = (id: string) => posRanks.combined.get(id) ?? null;

  const rows = useMemo(() => {
    const teamOf = new Map(allRosters.map(r => [r.rosterId, r]));
    return parsedContracts
      .filter(c => c.contractThrough === currentYear && (c.parsedSalaries[currentYear] || 0) > 0)
      .map(c => {
        const p = playerMap[c.playerId];
        const t = teamOf.get(c.rosterId);
        const fromRoster = t?.players.find(rp => rp.id === c.playerId);
        return {
          contract: c,
          playerId: c.playerId,
          name: p?.name ?? fromRoster?.name ?? (/^\d+$/.test(c.playerId) ? `Player ${c.playerId}` : c.playerId),
          position: p?.position ?? fromRoster?.position ?? "?",
          nflTeam: p?.team ?? null,
          yearsExp: p?.yearsExp ?? fromRoster?.yearsExp ?? null,
          salary: c.parsedSalaries[currentYear] || 0,
          rosterId: c.rosterId,
          teamName: t?.teamName ?? `Team ${c.rosterId}`,
          teamAvatar: t?.teamAvatar ?? null,
          teamInitials: t?.teamInitials ?? "?",
        };
      })
      .sort((a, b) => b.salary - a.salary);
  }, [allRosters, parsedContracts, playerMap, currentYear]);

  const shown = rows
    .filter(
      r =>
        (pos === "ALL" || r.position === pos) &&
        (team === "ALL" || String(r.rosterId) === team) &&
        (!search.trim() || r.name.toLowerCase().includes(search.trim().toLowerCase())),
    )
    .sort((a, b) => {
      if (sortBy === "rank") {
        // Players without a rank (no games yet) go last.
        const ra = rankOf(a.playerId) ?? Infinity;
        const rb = rankOf(b.playerId) ?? Infinity;
        if (ra !== rb) return ra - rb;
      }
      return b.salary - a.salary;
    });
  const total = shown.reduce((s, r) => s + r.salary, 0);
  const counts = shown.reduce<Record<string, number>>((m, r) => ((m[r.position] = (m[r.position] || 0) + 1), m), {});
  const positions = ["ALL", "QB", "RB", "WR", "TE", "K", "DEF"];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6 text-center">
            <div className="text-3xl font-bold text-orange-500">{shown.length}</div>
            <p className="text-sm text-muted-foreground">Expiring contracts</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 text-center">
            <div className="text-3xl font-bold">{formatMoney(total)}</div>
            <p className="text-sm text-muted-foreground">{currentYear} salary coming off</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6 text-center">
            <div className="flex justify-center gap-1.5 flex-wrap min-h-[32px]">
              {Object.entries(counts).map(([p, n]) => (
                <span key={p} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold ${positionColors[p] || "bg-muted"}`}>{p} {n}</span>
              ))}
            </div>
            <p className="text-sm text-muted-foreground mt-1">By position</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-sm font-heading uppercase tracking-wide flex items-center gap-2 mr-auto">
              <AlertTriangle className="w-4 h-4 text-orange-500" />
              Final contract year
            </CardTitle>
            <div className="flex gap-1 rounded-lg border border-border p-0.5">
              {positions.map(p => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={pos === p}
                  onClick={() => setPos(p)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${pos === p ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {p === "ALL" ? "All" : p}
                </button>
              ))}
            </div>
            <Select value={sortBy} onValueChange={v => setSortBy(v as "salary" | "rank")}>
              <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="salary">Sort: salary</SelectItem>
                <SelectItem value="rank">Sort: position rank</SelectItem>
              </SelectContent>
            </Select>
            <Select value={team} onValueChange={setTeam}>
              <SelectTrigger className="h-8 w-[170px] text-xs"><SelectValue placeholder="All teams" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All teams</SelectItem>
                {allRosters.map(r => <SelectItem key={r.rosterId} value={String(r.rosterId)}>{r.teamName}{r.rosterId === myRosterId ? " (you)" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search players" className="h-8 w-[160px] pl-7 text-xs" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead>Player</TableHead>
                <TableHead className="w-12 text-center">Pos</TableHead>
                <TableHead className="w-12 text-center">NFL</TableHead>
                <TableHead className="w-10 text-center">Exp</TableHead>
                <TableHead className="w-24 text-center">Pos rank (2 yr)</TableHead>
                <TableHead className="w-24 text-right">{currentYear} salary</TableHead>
                <TableHead>Team</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map(r => (
                <TableRow
                  key={`${r.rosterId}-${r.playerId}`}
                  className="text-sm cursor-pointer hover:bg-muted/60 transition-colors"
                  onClick={() => onOpenPlayer(r.playerId, r.rosterId, r.contract)}
                  data-testid={`row-expiring-${r.playerId}`}
                >
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Avatar className="w-7 h-7">
                        <AvatarImage src={`https://sleepercdn.com/content/nfl/players/${r.playerId}.jpg`} className="object-cover" />
                        <AvatarFallback className="text-[9px]">{getInitials(r.name)}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium truncate max-w-[180px]">{r.name}</span>
                      {r.contract.isRookieContract === 1 && <Badge variant="outline" className="text-[9px] px-1 py-0">Rookie</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-center"><PosBadge pos={r.position} /></TableCell>
                  <TableCell className="text-center text-xs">{r.nflTeam || "FA"}</TableCell>
                  <TableCell className="text-center text-xs tabular-nums">{r.yearsExp == null ? "—" : r.yearsExp === 0 ? "R" : r.yearsExp}</TableCell>
                  <TableCell className="text-center text-xs tabular-nums">
                    {rankOf(r.playerId) != null ? (
                      <span
                        title={`${production?.players[r.playerId]?.current ?? 0} pts this season · ${production?.players[r.playerId]?.previous ?? 0} pts last season`}
                        className={`font-bold ${rankTone(rankOf(r.playerId)!)}`}
                      >
                        {r.position}{rankOf(r.playerId)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatMoney(r.salary)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Avatar className="w-5 h-5">
                        {r.teamAvatar && <AvatarImage src={r.teamAvatar} />}
                        <AvatarFallback className="text-[8px]">{r.teamInitials}</AvatarFallback>
                      </Avatar>
                      <span className={r.rosterId === myRosterId ? "font-semibold" : ""}>{r.teamName}</span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {shown.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8 text-sm">No expiring contracts match</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <p className="px-4 py-3 text-xs text-muted-foreground border-t border-border/60">
            Players whose contract ends after {currentYear}. Position rank is fantasy points over the last two seasons among all players at the position, the same as on the Free Agency tab; hover for the points. Tap a player to see his card; you can tag or extend your own players from there while the window is open.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── League Cap Tab ───────────────────────────────────────────────────────────

function LeagueCapTab({
  allRosters,
  parsedContracts,
  deadCapEntries,
  currentYear,
  onSelectTeam,
  ownRosterId = null,
}: {
  allRosters: AllRosterEntry[];
  parsedContracts: ParsedContract[];
  deadCapEntries: DbDeadCapEntry[];
  currentYear: number;
  /** Called when a team row is clicked (the hub opens that team's contracts pop-up). */
  onSelectTeam?: (rosterId: number) => void;
  /** When set, only this team is shown. The League Cap page leaves this unset so every team shows. */
  ownRosterId?: number | null;
}) {
  const TOTAL_CAP = useLeagueRules().salaryCap;
  const [sortKey, setSortKey] = useState<"capUsed" | "available" | "expiring" | "future">("capUsed");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const teamSummaries: TeamCapSummary[] = useMemo(() => {
    const visibleRosters = ownRosterId == null ? allRosters : allRosters.filter(r => r.rosterId === ownRosterId);
    return visibleRosters.map(roster => {
      const contracts = parsedContracts.filter(c => c.rosterId === roster.rosterId);
      const deadCap = deadCapEntries.filter(dc => dc.rosterId === roster.rosterId);
      const deadCapTotal = deadCap.reduce((sum, dc) => {
        try {
          const sal = JSON.parse(dc.deadCapSalaries || "{}");
          return sum + (Number(sal[String(currentYear)]) || 0) / 10;
        } catch {
          return sum;
        }
      }, 0);
      const capFromContracts = contracts.reduce((sum, c) => sum + (c.parsedSalaries[currentYear] || 0), 0);
      const capUsed = capFromContracts + deadCapTotal;
      const available = TOTAL_CAP - capUsed;
      const expiringContracts = contracts.filter(c => c.contractThrough === currentYear);
      const expiringValue = expiringContracts.reduce((sum, c) => sum + (c.parsedSalaries[currentYear] || 0), 0);
      const futureYears = [currentYear + 1, currentYear + 2, currentYear + 3];
      const committedFuture = contracts.reduce((sum, c) => {
        return sum + futureYears.reduce((s, y) => s + (c.parsedSalaries[y] || 0), 0);
      }, 0);

      return {
        rosterId: roster.rosterId,
        teamName: roster.teamName,
        ownerName: roster.teamName,
        avatar: roster.teamAvatar,
        capUsed,
        deadCapTotal,
        available,
        expiringValue,
        expiringCount: expiringContracts.length,
        committedFuture,
        contractCount: contracts.filter(c => (c.parsedSalaries[currentYear] || 0) > 0).length,
        franchiseTagsUsed: contracts.filter(c => c.franchiseTagUsed === 1).length,
      };
    });
  }, [allRosters, parsedContracts, deadCapEntries, currentYear, ownRosterId]);

  const sorted = useMemo(() => {
    return [...teamSummaries].sort((a, b) => {
      let aVal = a[sortKey === "expiring" ? "expiringValue" : sortKey === "future" ? "committedFuture" : sortKey];
      let bVal = b[sortKey === "expiring" ? "expiringValue" : sortKey === "future" ? "committedFuture" : sortKey];
      return sortDir === "desc" ? (bVal as number) - (aVal as number) : (aVal as number) - (bVal as number);
    });
  }, [teamSummaries, sortKey, sortDir]);

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  const leagueCapUsed = teamSummaries.reduce((s, t) => s + t.capUsed, 0);
  const avgCapUsed = teamSummaries.length > 0 ? leagueCapUsed / teamSummaries.length : 0;
  const avgAvailable = TOTAL_CAP - avgCapUsed;
  const totalExpiring = teamSummaries.reduce((s, t) => s + t.expiringValue, 0);

  return (
    <div className="space-y-5">
      {/* League-wide summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Avg Cap Used" value={formatMoney(avgCapUsed)} sub={`Avg space: ${formatMoney(avgAvailable)}`} icon={BarChart2} />
        <StatCard label="Total Expiring" value={formatMoney(totalExpiring)} sub={`Coming off books after ${currentYear}`} icon={Clock} />
        <StatCard label="Teams Over 80% Cap" value={String(teamSummaries.filter(t => t.capUsed / TOTAL_CAP > 0.8).length)} sub="at risk of cap issues" icon={AlertTriangle} />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-heading uppercase tracking-wide">All-Team Cap Overview</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead className="pl-4">Team</TableHead>
                <TableHead>
                  <Button variant="ghost" size="sm" className="h-auto p-0 text-xs font-semibold" onClick={() => toggleSort("capUsed")}>
                    Cap Used <ArrowUpDown className="w-3 h-3 ml-1 inline" />
                  </Button>
                </TableHead>
                <TableHead className="text-right">Dead Cap</TableHead>
                <TableHead>
                  <Button variant="ghost" size="sm" className="h-auto p-0 text-xs font-semibold" onClick={() => toggleSort("available")}>
                    Available <ArrowUpDown className="w-3 h-3 ml-1 inline" />
                  </Button>
                </TableHead>
                <TableHead>
                  <Button variant="ghost" size="sm" className="h-auto p-0 text-xs font-semibold" onClick={() => toggleSort("expiring")}>
                    Expiring <ArrowUpDown className="w-3 h-3 ml-1 inline" />
                  </Button>
                </TableHead>
                <TableHead>
                  <Button variant="ghost" size="sm" className="h-auto p-0 text-xs font-semibold" onClick={() => toggleSort("future")}>
                    Committed Future <ArrowUpDown className="w-3 h-3 ml-1 inline" />
                  </Button>
                </TableHead>
                <TableHead className="text-center">Players</TableHead>
                <TableHead className="text-center">Tags</TableHead>
                <TableHead className="text-center w-20">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map(team => (
                <TableRow
                  key={team.rosterId}
                  className={`text-sm ${onSelectTeam ? "cursor-pointer hover:bg-muted/50" : ""}`}
                  onClick={onSelectTeam ? () => onSelectTeam(team.rosterId) : undefined}
                >
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-2">
                      <Avatar className="w-7 h-7">
                        {team.avatar && <AvatarImage src={team.avatar} />}
                        <AvatarFallback className="text-[9px]">{getInitials(team.teamName)}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium truncate max-w-[140px]">{team.teamName}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{formatMoney(team.capUsed)}</span>
                      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden flex">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.min(100, ((team.capUsed - team.deadCapTotal) / TOTAL_CAP) * 100)}%`,
                            backgroundColor: team.capUsed / TOTAL_CAP > 0.9 ? "#ea580c" : team.capUsed / TOTAL_CAP > 0.75 ? "#f59e0b" : "#22c55e",
                          }}
                        />
                        {team.deadCapTotal > 0 && (
                          <div className="h-full bg-red-500" style={{ width: `${Math.min(100, (team.deadCapTotal / TOTAL_CAP) * 100)}%` }} />
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">
                    {team.deadCapTotal > 0 ? formatMoney(team.deadCapTotal) : "—"}
                  </TableCell>
                  <TableCell>
                    <span className={team.available < 0 ? "text-red-500 font-semibold" : "text-emerald-600 font-semibold"}>
                      {formatMoney(team.available)}
                    </span>
                  </TableCell>
                  <TableCell>{formatMoney(team.expiringValue)} <span className="text-muted-foreground text-xs">({team.expiringCount})</span></TableCell>
                  <TableCell>{formatMoney(team.committedFuture)}</TableCell>
                  <TableCell className="text-center">{team.contractCount}</TableCell>
                  <TableCell className="text-center">{team.franchiseTagsUsed > 0 ? <Badge variant="outline" className="text-xs">{team.franchiseTagsUsed}</Badge> : "—"}</TableCell>
                  <TableCell className="text-center">
                    {team.capUsed / TOTAL_CAP > 0.9 ? (
                      <Badge variant="destructive" className="text-xs">Cap Risk</Badge>
                    ) : team.available < 0 ? (
                      <Badge variant="destructive" className="text-xs">Over Cap</Badge>
                    ) : team.capUsed / TOTAL_CAP < 0.5 ? (
                      <Badge variant="outline" className="text-xs text-emerald-600 border-emerald-500/50">Flexible</Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">Normal</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Free Agency Tab ──────────────────────────────────────────────────────────

function FreeAgencyTab({
  allRosters,
  parsedContracts,
  playerMap,
  currentYear,
  onOpenPlayer,
  ownRosterId = null,
  pendingExtensionKeys,
  pendingTagKeys,
}: {
  allRosters: AllRosterEntry[];
  parsedContracts: ParsedContract[];
  playerMap: Record<string, SleeperPlayer>;
  currentYear: number;
  onOpenPlayer: (playerId: string, rosterId: number, contract: ParsedContract | null) => void;
  /** When set, only this team's contracts are listed (used during Tag & Extension). */
  ownRosterId?: number | null;
  /** "rosterId-playerId" keys for extensions / tags that are applied but not saved yet. */
  pendingExtensionKeys?: Set<string>;
  pendingTagKeys?: Set<string>;
}) {
  const [filterPos, setFilterPos] = useState("ALL");
  const [filterSeason, setFilterSeason] = useState(String(currentYear));
  const [searchTerm, setSearchTerm] = useState("");

  const seasons = [currentYear, currentYear + 1, currentYear + 2, currentYear + 3];

  // Build team lookup
  const teamByRosterId: Record<number, string> = {};
  for (const r of allRosters) {
    teamByRosterId[r.rosterId] = r.teamName;
  }

  // Build performance lookup
  const perfByPlayerId: Record<string, RosterPlayer> = {};
  for (const r of allRosters) {
    for (const p of r.players) {
      perfByPlayerId[p.id] = p;
    }
  }

  const filterYear = Number(filterSeason);

  const expiringPlayers = useMemo(() => {
    return parsedContracts
      .filter(c => ownRosterId == null || c.rosterId === ownRosterId)
      .filter(c => c.contractThrough === filterYear && (c.parsedSalaries[filterYear] || 0) > 0)
      .map(c => {
        const player = playerMap[c.playerId] || perfByPlayerId[c.playerId];
        const perf = perfByPlayerId[c.playerId];
        const teamName = teamByRosterId[c.rosterId] || `Team ${c.rosterId}`;
        return {
          ...c,
          playerName: player?.name || `Player ${c.playerId.slice(0, 6)}`,
          position: (player as any)?.position || "?",
          age: (player as any)?.age || null,
          teamName,
          currentSalary: c.parsedSalaries[filterYear] || 0,
          seasonPoints: perf?.seasonPoints || 0,
          weeklyAvg: perf?.weeklyAvg || 0,
          isFranchiseTagEligible: c.hasBeenFranchiseTagged === 0,
          isExtensionEligible: c.hasBeenExtended === 0 && c.contractThrough === currentYear,
        };
      })
      .filter(p => {
        if (filterPos !== "ALL" && p.position !== filterPos) return false;
        if (searchTerm && !p.playerName.toLowerCase().includes(searchTerm.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => b.currentSalary - a.currentSalary);
  }, [parsedContracts, filterYear, filterPos, searchTerm, playerMap, perfByPlayerId, teamByRosterId, ownRosterId]);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search players..."
            className="pl-9 h-9"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <Select value={filterSeason} onValueChange={setFilterSeason}>
          <SelectTrigger className="w-32 h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {seasons.map(y => (
              <SelectItem key={y} value={String(y)}>After {y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterPos} onValueChange={setFilterPos}>
          <SelectTrigger className="w-28 h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Pos</SelectItem>
            {["QB", "RB", "WR", "TE", "K", "DEF"].map(pos => (
              <SelectItem key={pos} value={pos}>{pos}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto text-xs text-muted-foreground">
          {expiringPlayers.length} player{expiringPlayers.length !== 1 ? "s" : ""} ·{" "}
          {formatMoney(expiringPlayers.reduce((s, p) => s + p.currentSalary, 0))} off the books
        </div>
      </div>

      {/* Player table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="text-xs">
                <TableHead className="pl-4">Player</TableHead>
                <TableHead className="w-10">Pos</TableHead>
                <TableHead>Team</TableHead>
                <TableHead className="text-right">Salary</TableHead>
                <TableHead className="text-right">Age</TableHead>
                <TableHead className="text-right">Pts</TableHead>
                <TableHead className="text-right">PPG</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expiringPlayers.map(p => {
                const pendingKey = `${p.rosterId}-${p.playerId}`;
                const extPending = pendingExtensionKeys?.has(pendingKey) ?? false;
                const tagPending = pendingTagKeys?.has(pendingKey) ?? false;
                return (
                <TableRow
                  key={`${p.rosterId}-${p.playerId}`}
                  className="text-sm cursor-pointer hover:bg-muted/60 transition-colors"
                  onClick={() => onOpenPlayer(p.playerId, p.rosterId, p as unknown as ParsedContract)}
                >
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-2">
                      <Avatar className="w-7 h-7">
                        <AvatarImage src={`https://sleepercdn.com/content/nfl/players/${p.playerId}.jpg`} className="object-cover" />
                        <AvatarFallback className="text-[9px]">{getInitials(p.playerName)}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium">{p.playerName}</span>
                    </div>
                  </TableCell>
                  <TableCell><PosBadge pos={p.position} /></TableCell>
                  <TableCell className="text-muted-foreground text-xs">{p.teamName}</TableCell>
                  <TableCell className="text-right font-semibold">{formatMoney(p.currentSalary)}</TableCell>
                  <TableCell className="text-right text-muted-foreground">{p.age ?? "—"}</TableCell>
                  <TableCell className="text-right">{p.seasonPoints > 0 ? p.seasonPoints.toFixed(1) : "—"}</TableCell>
                  <TableCell className="text-right">{p.weeklyAvg > 0 ? p.weeklyAvg.toFixed(1) : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {!extPending && !tagPending && p.isFranchiseTagEligible && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 border-amber-500/50 text-amber-600">Tag Eligible</Badge>
                      )}
                      {!extPending && !tagPending && p.isExtensionEligible && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 border-blue-500/50 text-blue-600">Ext. Window</Badge>
                      )}
                      {extPending && (
                        <Badge
                          variant="outline"
                          title="Not submitted yet. Submit it in Contract Actions."
                          className="text-[9px] px-1 py-0 border-amber-500/50 text-amber-600"
                        >
                          Extension Applied
                        </Badge>
                      )}
                      {tagPending && (
                        <Badge
                          variant="outline"
                          title="Not submitted yet. Submit it in Contract Actions."
                          className="text-[9px] px-1 py-0 border-rose-500/50 text-rose-600"
                        >
                          Tag Applied
                        </Badge>
                      )}
                      {p.franchiseTagUsed === 1 && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 border-rose-500/50 text-rose-600">Tagged</Badge>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
                );
              })}
              {expiringPlayers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-10 text-sm">
                    No expiring contracts found for the selected filters
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Roster Management Tab ────────────────────────────────────────────────────

function ExtensionModal({
  open,
  onClose,
  onConfirm,
  contract,
  playerName,
  position,
  currentSalary,
  currentYear,
  isLoading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (params: { extensionType: number; extensionYear: number }) => void;
  contract: ParsedContract | null;
  playerName: string;
  position: string;
  currentSalary: number;
  currentYear: number;
  isLoading: boolean;
}) {
  const leagueRules = useLeagueRules();
  const [extensionType, setExtensionType] = useState<string>("1");
  if (!contract) return null;

  // An extension always starts the season after it is made.
  const extensionYear = currentYear + 1;
  const multipliers = [0, 1.2, 1.5, 1.8, 2.0];
  const extType = Number(extensionType);
  const projectedSalary = currentSalary * (multipliers[extType] || 1.2);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading">Apply Extension</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              <AvatarImage src={`https://sleepercdn.com/content/nfl/players/${contract.playerId}.jpg`} />
              <AvatarFallback>{getInitials(playerName)}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold">{playerName}</p>
              <div className="flex items-center gap-2">
                <PosBadge pos={position} />
                <span className="text-xs text-muted-foreground">Contract through {contractThrough}</span>
              </div>
            </div>
          </div>
          <Separator />
          <div className="space-y-2">
            <Label className="text-sm">Extension Type</Label>
            <Select value={extensionType} onValueChange={setExtensionType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXTENSION_TYPES.map(t => (
                  <SelectItem key={t.value} value={String(t.value)}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-lg bg-muted/50 border border-border p-3 text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Current salary</span>
              <span className="font-medium">{formatMoney(currentSalary)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Extension year</span>
              <span className="font-medium">{extensionYear}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Multiplier</span>
              <span className="font-medium">{multipliers[extType]}×</span>
            </div>
            <Separator />
            <div className="flex justify-between font-semibold">
              <span>Projected extension salary</span>
              <span className="text-amber-500">{formatMoney(projectedSalary)}</span>
            </div>
          </div>
          {contract.isRookieContract === 1 && (
            <p className="text-xs text-blue-500">This is a rookie contract — counts toward the rookie extension limit (max {leagueRules.extensions.rookiePerSeason}/season).</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button onClick={() => onConfirm({ extensionType: extType, extensionYear })} disabled={isLoading} className="bg-amber-500 hover:bg-amber-600 text-black">
            {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Apply Extension
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FranchiseTagModal({
  open,
  onClose,
  onConfirm,
  contract,
  playerName,
  position,
  currentSalary,
  isLoading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  contract: ParsedContract | null;
  playerName: string;
  position: string;
  currentSalary: number;
  isLoading: boolean;
}) {
  if (!contract) return null;
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-heading">Apply Franchise Tag</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-3">
            <Avatar className="w-10 h-10">
              <AvatarImage src={`https://sleepercdn.com/content/nfl/players/${contract.playerId}.jpg`} />
              <AvatarFallback>{getInitials(playerName)}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold">{playerName}</p>
              <PosBadge pos={position} />
            </div>
          </div>
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-sm space-y-1">
            <p className="font-semibold text-amber-600">Franchise Tag Details</p>
            <p className="text-muted-foreground text-xs">
              Salary will be set to the top-5 average at this position ({position}).
              The player can only be tagged once per stint on this roster.
            </p>
          </div>
          <div className="text-sm text-muted-foreground">
            Current salary: <span className="font-medium text-foreground">{formatMoney(currentSalary)}</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>Cancel</Button>
          <Button onClick={onConfirm} disabled={isLoading} variant="default">
            {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Shield className="w-4 h-4 mr-2" />}
            Apply Tag
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RosterManagementTab({
  selectedRosterId,
  setSelectedRosterId,
  allRosters,
  parsedContracts,
  rawRosters,
  playerMap,
  extensions,
  currentYear,
  leagueId,
  userId,
  onOpenPlayer,
  windowOpen,
}: {
  windowOpen: boolean;
  selectedRosterId: number | null;
  setSelectedRosterId: (id: number) => void;
  allRosters: AllRosterEntry[];
  parsedContracts: ParsedContract[];
  rawRosters: any[];
  playerMap: Record<string, SleeperPlayer>;
  extensions: TeamExtension[];
  currentYear: number;
  leagueId: string;
  userId: string;
  onOpenPlayer: (playerId: string, rosterId: number, contract: ParsedContract | null) => void;
}) {
  const TOTAL_CAP = useLeagueRules().salaryCap;
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filterPos, setFilterPos] = useState("ALL");
  const [extensionTarget, setExtensionTarget] = useState<ParsedContract | null>(null);
  const [tagTarget, setTagTarget] = useState<ParsedContract | null>(null);

  const teamRaw = rawRosters.find(r => r.roster_id === selectedRosterId);
  const teamEntry = allRosters.find(r => r.rosterId === selectedRosterId);
  const teamContracts = parsedContracts.filter(c => c.rosterId === selectedRosterId);
  const teamExtensions = extensions.filter(e => e.rosterId === selectedRosterId);

  // All player IDs on this roster (including K/DEF)
  const allPlayerIds: string[] = teamRaw?.players || [];

  // Build performance map from all-rosters
  const perfMap: Record<string, RosterPlayer> = {};
  if (teamEntry) {
    for (const p of teamEntry.players) {
      perfMap[p.id] = p;
    }
  }

  // Enrich contract data with player metadata
  const enrichedContracts = useMemo(() => {
    // Contracts with metadata
    const contractedMap: Record<string, ParsedContract> = {};
    for (const c of teamContracts) contractedMap[c.playerId] = c;

    return allPlayerIds
      .map(pid => {
        const contract = contractedMap[pid];
        const player = playerMap[pid] || perfMap[pid];
        const perf = perfMap[pid];
        const name = perf?.name || player?.name || `Player ${pid.slice(0, 6)}`;
        const position = perf?.position || (player as any)?.position || "?";
        return {
          playerId: pid,
          name,
          position,
          age: perf?.age ?? (player as any)?.age ?? null,
          seasonPoints: perf?.seasonPoints ?? 0,
          weeklyAvg: perf?.weeklyAvg ?? 0,
          contract,
          hasSalary: contract && Object.values(contract.parsedSalaries).some(v => v > 0),
        };
      })
      .filter(p => {
        if (filterPos !== "ALL" && p.position !== filterPos) return false;
        if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => {
        const posOrder = ["QB", "RB", "WR", "TE", "K", "DEF"];
        const posA = posOrder.indexOf(a.position);
        const posB = posOrder.indexOf(b.position);
        if (posA !== posB) return posA - posB;
        const salA = a.contract?.parsedSalaries[currentYear] || 0;
        const salB = b.contract?.parsedSalaries[currentYear] || 0;
        return salB - salA;
      });
  }, [allPlayerIds, teamContracts, playerMap, perfMap, filterPos, search, currentYear]);

  // Extension mutation
  const extensionMutation = useMutation({
    mutationFn: async ({ extensionType, extensionYear }: { extensionType: number; extensionYear: number }) => {
      if (!extensionTarget) throw new Error("No target");
      const contract = extensionTarget;
      const currentSalary = contract.parsedSalaries[currentYear] || 0;
      const playerInfo = playerMap[contract.playerId] || perfMap[contract.playerId];
      const playerName = perfMap[contract.playerId]?.name || playerInfo?.name || "Player";

      const res = await fetch(`/api/league/${leagueId}/extensions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rosterId: contract.rosterId,
          playerId: contract.playerId,
          playerName,
          currentSalary: Math.round(currentSalary * 10),
          extensionType,
          extensionYear,
          season: currentYear,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to apply extension");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/league", leagueId, "contracts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/league", leagueId, "extensions", String(currentYear)] });
      setExtensionTarget(null);
      toast({ title: "Extension Applied", description: "Extension has been applied successfully." });
    },
    onError: (err: Error) => {
      toast({ title: "Extension Failed", description: err.message, variant: "destructive" });
    },
  });

  // Franchise tag mutation (commissioner bypass)
  const tagMutation = useMutation({
    mutationFn: async () => {
      if (!tagTarget) throw new Error("No target");
      const playerInfo = playerMap[tagTarget.playerId] || perfMap[tagTarget.playerId];
      const position = perfMap[tagTarget.playerId]?.position || (playerInfo as any)?.position || "FLEX";
      // POST with commissioner userId (server will accept commissioner bypass)
      const res = await fetch(`/api/league/${leagueId}/franchise-tag`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          rosterId: tagTarget.rosterId,
          playerId: tagTarget.playerId,
          position,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to apply franchise tag");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/league", leagueId, "contracts"] });
      setTagTarget(null);
      toast({ title: "Franchise Tag Applied", description: "Franchise tag has been applied." });
    },
    onError: (err: Error) => {
      toast({ title: "Tag Failed", description: err.message, variant: "destructive" });
    },
  });

  // Only the commissioner can undo a tag, and only while the season it covers has not started (the server checks too).
  const canUndoTags = useIsCommissioner();
  // Undo franchise tag mutation
  const undoTagMutation = useMutation({
    mutationFn: async (contract: ParsedContract) => {
      const res = await fetch(`/api/league/${leagueId}/franchise-tag/undo`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, rosterId: contract.rosterId, playerId: contract.playerId }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to undo franchise tag");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/league", leagueId, "contracts"] });
      toast({ title: "Franchise Tag Removed" });
    },
    onError: (err: Error) => {
      toast({ title: "Undo Failed", description: err.message, variant: "destructive" });
    },
  });

  const extensionPlayerName = extensionTarget
    ? (perfMap[extensionTarget.playerId]?.name || playerMap[extensionTarget.playerId]?.name || "Player")
    : "";
  const extensionPosition = extensionTarget
    ? (perfMap[extensionTarget.playerId]?.position || (playerMap[extensionTarget.playerId] as any)?.position || "?")
    : "";
  const tagPlayerName = tagTarget
    ? (perfMap[tagTarget.playerId]?.name || playerMap[tagTarget.playerId]?.name || "Player")
    : "";
  const tagPosition = tagTarget
    ? (perfMap[tagTarget.playerId]?.position || (playerMap[tagTarget.playerId] as any)?.position || "?")
    : "";

  const capUsed = teamContracts.reduce((sum, c) => sum + (c.parsedSalaries[currentYear] || 0), 0);
  const capSpace = TOTAL_CAP - capUsed;

  return (
    <div className="space-y-5">
      {/* Team selector & cap bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          {teamEntry?.teamAvatar && (
            <Avatar className="w-9 h-9">
              <AvatarImage src={teamEntry.teamAvatar} />
              <AvatarFallback>{getInitials(teamEntry.teamName)}</AvatarFallback>
            </Avatar>
          )}
          <div>
            <p className="font-semibold font-heading text-sm">{teamEntry?.teamName || "No team selected"}</p>
            {selectedRosterId && (
              <p className="text-xs text-muted-foreground">
                Cap used: <span className="font-semibold text-foreground">{formatMoney(capUsed)}</span>
                {" / "}${TOTAL_CAP} ·{" "}
                <span className={capSpace < 0 ? "text-red-500" : "text-emerald-600"}>{formatMoney(capSpace)} available</span>
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="Search..."
              className="pl-8 h-8 w-40 text-sm"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <Select value={filterPos} onValueChange={setFilterPos}>
            <SelectTrigger className="w-24 h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Pos</SelectItem>
              {["QB", "RB", "WR", "TE", "K", "DEF"].map(pos => (
                <SelectItem key={pos} value={pos}>{pos}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Pending extensions for this team */}
      {teamExtensions.filter(e => e.status === "pending").length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="text-xs font-semibold text-amber-600 mb-2 uppercase tracking-wide">Pending Extensions</p>
          <div className="flex flex-wrap gap-2">
            {teamExtensions
              .filter(e => e.status === "pending")
              .map(ext => (
                <div key={ext.id} className="flex items-center gap-2 rounded border border-amber-500/20 bg-background px-2 py-1 text-xs">
                  <span className="font-medium">{ext.playerName}</span>
                  <span className="text-muted-foreground">{EXTENSION_TYPES.find(t => t.value === ext.extensionType)?.label?.split(" ")[0] || `${ext.extensionType}-yr`} ext</span>
                  <span className="text-amber-500">{formatMoney(ext.extensionSalary / 10)}</span>
                  <Badge variant="outline" className="text-[9px] px-1 py-0 text-amber-600 border-amber-500/50">Pending</Badge>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Contract table */}
      <Card>
        <CardContent className="p-0">
          <ScrollArea className="w-full">
            <Table>
              <TableHeader>
                <TableRow className="text-xs">
                  <TableHead className="pl-4">Player</TableHead>
                  <TableHead>Pos</TableHead>
                  <TableHead className="text-right">Age</TableHead>
                  <TableHead className="text-right">Pts</TableHead>
                  {[currentYear, currentYear + 1, currentYear + 2, currentYear + 3].map(y => (
                    <TableHead key={y} className="text-right w-16">{y}</TableHead>
                  ))}
                  <TableHead className="text-right w-16">Thru</TableHead>
                  <TableHead className="text-center w-24">Type</TableHead>
                  <TableHead className="text-center w-32">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {enrichedContracts.map(row => {
                  const c = row.contract;
                  const hasTag = c?.franchiseTagUsed === 1;
                  const hasExt = c?.extensionApplied === 1;
                  const canTag = windowOpen && c && c.hasBeenFranchiseTagged === 0 && !hasTag && c.contractThrough === currentYear;
                  const canExtend = windowOpen && c && c.contractThrough === currentYear && c.hasBeenExtended === 0 && !hasExt;
                  return (
                    <TableRow
                      key={row.playerId}
                      className={`text-sm cursor-pointer hover:bg-muted/60 transition-colors ${!row.hasSalary ? "opacity-60" : ""}`}
                      onClick={() => onOpenPlayer(row.playerId, selectedRosterId ?? 0, c ?? null)}
                    >
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-2">
                          <Avatar className="w-7 h-7">
                            <AvatarImage src={`https://sleepercdn.com/content/nfl/players/${row.playerId}.jpg`} className="object-cover" />
                            <AvatarFallback className="text-[9px]">{getInitials(row.name)}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium truncate max-w-[130px]">{row.name}</span>
                        </div>
                      </TableCell>
                      <TableCell><PosBadge pos={row.position} /></TableCell>
                      <TableCell className="text-right text-muted-foreground">{row.age ?? "—"}</TableCell>
                      <TableCell className="text-right">{row.seasonPoints > 0 ? row.seasonPoints.toFixed(1) : "—"}</TableCell>
                      {[currentYear, currentYear + 1, currentYear + 2, currentYear + 3].map(y => (
                        <TableCell key={y} className="text-right">
                          {c && (c.parsedSalaries[y] || 0) > 0
                            ? <span className={y === currentYear ? "font-semibold text-amber-500" : ""}>{formatMoney(c.parsedSalaries[y] || 0)}</span>
                            : <span className="text-muted-foreground/40">—</span>}
                        </TableCell>
                      ))}
                      <TableCell className="text-right text-muted-foreground text-xs">{c?.contractThrough ?? "—"}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex flex-wrap justify-center gap-0.5">
                          {hasTag && <Badge className="text-[9px] px-1 py-0 bg-amber-500/20 text-amber-600 border-amber-500/30 border">Tagged</Badge>}
                          {hasExt && <Badge className="text-[9px] px-1 py-0 bg-blue-500/20 text-blue-600 border-blue-500/30 border">Extended</Badge>}
                          {c?.isRookieContract === 1 && <Badge className="text-[9px] px-1 py-0 bg-emerald-500/20 text-emerald-600 border-emerald-500/30 border">Rookie</Badge>}
                          {!c && <span className="text-[9px] text-muted-foreground">No contract</span>}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        {c && (
                          <div className="flex justify-center gap-1">
                            {canExtend && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px] border-blue-500/50 text-blue-600 hover:bg-blue-500/10"
                                onClick={e => { e.stopPropagation(); setExtensionTarget(c); }}
                              >
                                Extend
                              </Button>
                            )}
                            {canTag && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px] border-amber-500/50 text-amber-600 hover:bg-amber-500/10"
                                onClick={e => { e.stopPropagation(); setTagTarget(c); }}
                              >
                                Tag
                              </Button>
                            )}
                            {hasTag && canUndoTags && (c.franchiseTagYear ?? currentYear + 1) > currentYear && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive"
                                onClick={e => { e.stopPropagation(); undoTagMutation.mutate(c); }}
                                disabled={undoTagMutation.isPending}
                              >
                                Undo Tag
                              </Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {enrichedContracts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center text-muted-foreground py-8 text-sm">
                      No players found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Modals */}
      <ExtensionModal
        open={!!extensionTarget}
        onClose={() => setExtensionTarget(null)}
        onConfirm={params => extensionMutation.mutate(params)}
        contract={extensionTarget}
        playerName={extensionPlayerName}
        position={extensionPosition}
        currentSalary={extensionTarget?.parsedSalaries[currentYear] || 0}
        currentYear={currentYear}
        isLoading={extensionMutation.isPending}
      />
      <FranchiseTagModal
        open={!!tagTarget}
        onClose={() => setTagTarget(null)}
        onConfirm={() => tagMutation.mutate()}
        contract={tagTarget}
        playerName={tagPlayerName}
        position={tagPosition}
        currentSalary={tagTarget?.parsedSalaries[currentYear] || 0}
        isLoading={tagMutation.isPending}
      />
    </div>
  );
}

// ─── Rookie contract sync (commissioner) ──────────────────────────────────────

function SyncRookieContractsCard({ leagueId, userId }: { leagueId: string; userId: string }) {
  const { toast } = useToast();
  const sync = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/league/${leagueId}/rookie-contracts/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not sync rookie contracts");
      return body as { season: number; created: string[]; flagged: string[]; skipped: { name: string; reason: string }[]; draftFound: boolean };
    },
    onSuccess: r => {
      queryClient.invalidateQueries({ queryKey: ["/api/league", leagueId, "contracts"] });
      if (!r.draftFound) {
        toast({ title: "No completed rookie draft found", description: `Nothing to sync for ${r.season}.`, variant: "destructive" });
        return;
      }
      const skipped = r.skipped.length ? ` ${r.skipped.length} skipped: ${r.skipped.slice(0, 4).map(x => `${x.name} (${x.reason})`).join(", ")}${r.skipped.length > 4 ? "…" : ""}.` : "";
      toast({
        title: "Rookie contracts synced",
        description: `${r.created.length} created, ${r.flagged.length} marked as rookie deals.${skipped}`,
      });
    },
    onError: (e: Error) => toast({ title: "Sync failed", description: e.message, variant: "destructive" }),
  });
  return (
    <Card className="mb-4">
      <CardContent className="pt-4 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-muted-foreground max-w-xl">
          Gives everyone drafted this season a 3-year rookie contract at the pay scale, and marks existing pay-scale deals as rookie
          contracts. Runs automatically at the start of a league year. Safe to run again.
        </p>
        <Button size="sm" variant="outline" disabled={sync.isPending} onClick={() => sync.mutate()}>
          {sync.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
          Sync rookie contracts
        </Button>
      </CardContent>
    </Card>
  );
}

// ─── Contract Actions (phase-driven) ──────────────────────────────────────────

const PHASE_ACTION_COPY: Record<LeaguePhaseId, { title: string; detail: string }> = {
  league_year_rollover: {
    title: "New league year",
    detail: "Contracts that ended last season are off the books and those players are free agents. Free agency bidding opens next.",
  },
  fa_round_1: {
    title: "Place your Round 1 bids",
    detail: "Blind bids, no minimum. Highest total value wins; a tie goes to the higher yearly salary. You may bid past your cap.",
  },
  round_1_results: {
    title: "Review your Round 1 wins",
    detail: "If your wins put you over the cap in any season, reject the ones you choose until every season fits. Confirming signs the players you keep. Every team must confirm before Round 2 opens.",
  },
  rfa_match_1: {
    title: "Match or release your RFA",
    detail: "Match the exact years and salary, or let him walk. Your own RFA offers count against your cap until the window closes.",
  },
  fa_round_2: {
    title: "Place your Round 2 bids",
    detail: "Bid on any player still unsigned. Same rules as Round 1, and your Round 1 signings now count against your cap.",
  },
  round_2_results: {
    title: "Review your Round 2 wins",
    detail: "Same rules as Round 1. Confirming signs the players you keep. Players still unsigned become in-season free agents.",
  },
  rfa_match_2: {
    title: "Match or release your RFA",
    detail: "Match the exact years and salary, or let him walk. Your own RFA offers count against your cap until the window closes.",
  },
  fa_recap: {
    title: "Free agency recap and rookie draft",
    detail: "Every player signed in free agency. The rookie draft is next; drafted players get rookie contracts once it is complete.",
  },
  regular_season: {
    title: "Tag and extension window is open",
    detail: "Tag or extend players whose contracts end this season. Trades are open in the Trade Center. The window closes automatically after Week 14.",
  },
  deadline_passed: {
    title: "The deadline has passed",
    detail: "Tags, extensions and trades are closed until next season. After the championship the commissioner rolls the league over to the next league year.",
  },
};

function ContractActionsBanner({
  currentPhase,
  phases,
  manualStages = false,
}: {
  currentPhase: LeaguePhaseId;
  phases: PhaseConfigEntry[];
  manualStages?: boolean;
}) {
  const leagueRules = useLeagueRules();
  const ACTIVE_PHASES = activePhases(leagueRules);
  const baseCopy = PHASE_ACTION_COPY[currentPhase];
  // The copy says "Week 14"; use this league's deadline week.
  const copy = {
    ...baseCopy,
    detail: manualStages
      ? baseCopy.detail.replace(/ The window closes automatically after Week 14\./, " The window stays open until the commissioner moves the stage.")
      : baseCopy.detail.replace(/Week 14/g, `Week ${leagueRules.contractDeadlineWeek}`),
  };
  const entry = phases.find(p => p.id === currentPhase);
  const idx = ACTIVE_PHASES.indexOf(currentPhase);
  const next = idx >= 0 && idx < ACTIVE_PHASES.length - 1 ? ACTIVE_PHASES[idx + 1] : null;
  const nextEntry = next ? phases.find(p => p.id === next) : undefined;

  return (
    <Card className="mb-6 border-amber-500/40 bg-amber-500/5">
      <CardContent className="py-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="outline" className="border-amber-500/50 text-amber-600">
              {PHASE_LABELS[currentPhase]}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {manualStages ? "Moved by the commissioner" : `Closes ${formatPhaseDate(entry?.endAt ?? null)}`}
            </span>
          </div>
          <h2 className="text-lg font-semibold font-heading">{copy.title}</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{copy.detail}</p>
        </div>
        {next && (
          <div className="text-xs text-muted-foreground sm:text-right">
            <div className="uppercase tracking-wide">Up next</div>
            <div className="font-medium text-foreground">{PHASE_LABELS[next]}</div>
            <div>{formatPhaseDate(nextEntry?.startAt ?? null)}</div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ContractsHub() {
  const leagueRules = useLeagueRules();
  const TOTAL_CAP = useLeagueRules().salaryCap;
  const { user, league, season } = useSleeper();
  const [, setLocation] = useLocation();
  const currentYear = parseInt(season) || new Date().getFullYear();
  const { tags: pendingTags, addTag: addPendingTag, removeTag: removePendingTag } = usePendingTags(league?.leagueId, currentYear);

  const isCommissioner = useIsCommissioner();

  const [activeTab, setActiveTab] = useState("overview");
  const [selectedRosterId, setSelectedRosterId] = useState<number | null>(null);
  const [playerTarget, setPlayerTarget] = useState<PlayerCardTarget | null>(null);

  // Data fetching
  const { data: allRosters = [], isLoading: rostersLoading } = useQuery<AllRosterEntry[]>({
    queryKey: ["/api/sleeper/league", league?.leagueId, "all-rosters"],
    enabled: !!league?.leagueId,
  });

  const { data: rawRosters = [] } = useQuery<any[]>({
    queryKey: ["/api/sleeper/league", league?.leagueId, "rosters"],
    enabled: !!league?.leagueId,
  });

  const { data: dbContracts = [] } = useQuery<DbPlayerContract[]>({
    queryKey: ["/api/league", league?.leagueId, "contracts"],
    enabled: !!league?.leagueId,
  });

  const { data: deadCapEntries = [] } = useQuery<DbDeadCapEntry[]>({
    queryKey: ["/api/leagues", league?.leagueId, "dead-cap"],
    enabled: !!league?.leagueId,
  });

  const { data: extensions = [] } = useQuery<TeamExtension[]>({
    queryKey: ["/api/league", league?.leagueId, "extensions", String(currentYear)],
    queryFn: async () => {
      const res = await fetch(`/api/league/${league?.leagueId}/extensions/${currentYear}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: !!league?.leagueId,
  });

  const pendingExtensionKeys = useMemo(
    () => new Set(extensions.filter(e => e.status === "pending").map(e => `${e.rosterId}-${e.playerId}`)),
    [extensions],
  );
  const pendingTagKeys = useMemo(() => new Set(pendingTags.map(t => `${t.rosterId}-${t.playerId}`)), [pendingTags]);

  const { data: playersArray = [] } = useQuery<SleeperPlayer[]>({
    queryKey: ["/api/sleeper/players"],
    enabled: !!league?.leagueId,
  });

  const playerMap = useMemo(() => {
    const map: Record<string, SleeperPlayer> = {};
    for (const p of playersArray) {
      map[p.id] = p;
    }
    return map;
  }, [playersArray]);

  const positionOf = useCallback((id: string) => (playerMap[id] as any)?.position as string | undefined, [playerMap]);

  // A contract counts for a team when the player is on that team's Sleeper roster.
  // During the offseason a contract for a player on no roster also counts: that is a free agent just signed in a bid
  // round, before the commissioner moves him in Sleeper. Anything else filed under a team is "orphaned" and left out.
  const { data: phaseForCap } = useContractPhase(league?.leagueId);
  const offseasonForCap = phaseForCap ? isOffseasonPhase(phaseForCap.current) : false;
  const { parsedContracts, orphanedContracts } = useMemo(() => {
    const all: ParsedContract[] = dbContracts.map(c => {
      const parsedSalaries = parseSalaries(c.salaries);
      const contractThrough = getContractThrough(parsedSalaries);
      return { ...c, parsedSalaries, contractThrough };
    });
    if (rawRosters.length === 0) return { parsedContracts: all, orphanedContracts: [] as ParsedContract[] };
    const onRoster = new Map<number, Set<string>>();
    const onAnyRoster = new Map<string, number>();
    for (const r of rawRosters) {
      const ids: string[] = (r.players || []).map((id: unknown) => String(id));
      onRoster.set(r.roster_id, new Set(ids));
      ids.forEach(id => onAnyRoster.set(id, r.roster_id));
    }
    const counted: ParsedContract[] = [];
    const orphaned: ParsedContract[] = [];
    for (const c of all) {
      const unrostered = !onAnyRoster.has(c.playerId);
      // Expired contracts of unrostered players stay visible: they make up the free agent pool.
      const expired = (c.contractThrough ?? 0) < currentYear;
      if (onRoster.get(c.rosterId)?.has(c.playerId) || (unrostered && (offseasonForCap || expired))) counted.push(c);
      else if ((c.parsedSalaries[currentYear] || 0) > 0 || Object.entries(c.parsedSalaries).some(([y, v]) => Number(y) > currentYear && v > 0)) orphaned.push(c);
    }
    return { parsedContracts: counted, orphanedContracts: orphaned };
  }, [dbContracts, rawRosters, offseasonForCap, currentYear]);

  // The hub shows the team selected for the whole site. Only the commissioner can switch to look at (and act for)
  // other teams; every other owner stays on their own team.
  const myRosterId = allRosters.find(r => user?.userId && r.ownerId === user.userId)?.rosterId ?? null;
  const canActOnSelected = isCommissioner || (selectedRosterId != null && selectedRosterId === myRosterId);

  // Start on the team selected for the whole app (account menu → Select Your Team), and follow it when it changes.
  // The View team picker can still be used to look at other teams in the meantime.
  const lastAppTeamRef = useRef<number | null>(null);
  useEffect(() => {
    if (allRosters.length === 0) return;
    if (myRosterId != null && myRosterId !== lastAppTeamRef.current) {
      lastAppTeamRef.current = myRosterId;
      setSelectedRosterId(myRosterId);
      return;
    }
    if (!isCommissioner && myRosterId != null && selectedRosterId !== myRosterId) {
      setSelectedRosterId(myRosterId);
      return;
    }
    if (selectedRosterId === null) setSelectedRosterId(myRosterId ?? allRosters[0].rosterId);
  }, [allRosters, selectedRosterId, myRosterId, isCommissioner]);

  const [capCardRosterId, setCapCardRosterId] = useState<number | null>(null);
  const openPlayer = useCallback((playerId: string, rosterId: number, contract: ParsedContract | null) => {
    const teamEntry = allRosters.find(r => r.rosterId === rosterId);
    setPlayerTarget({
      playerId,
      rosterId,
      contract,
      teamName: teamEntry?.teamName ?? `Team ${rosterId}`,
    });
  }, [allRosters]);

  const { toast: hubToast } = useToast();
  const { data: phaseState } = useContractPhase(league?.leagueId);
  const currentPhase: LeaguePhaseId = phaseState?.current ?? "regular_season";
  // Tags, extensions and trades are open in the regular season until the league's deadline week is complete.
  const windowOpen = currentPhase === "regular_season";
  // The salary projection is for the next season with no games played yet.
  const projectionYear = phaseState?.projectionYear ?? currentYear + 1;

  // From the rollover until the rookie draft is complete: expected rookie contracts for each team's picks.
  const { data: draftCapitalData } = useQuery<DraftCapitalData>({
    queryKey: ["/api/league", league?.leagueId, "draft-capital"],
    queryFn: async () => {
      const res = await fetch(`/api/league/${league?.leagueId}/draft-capital`);
      if (!res.ok) throw new Error("Could not load draft capital");
      return res.json();
    },
    enabled: !!league?.leagueId && isOffseasonPhase(currentPhase),
    staleTime: 5 * 60 * 1000,
  });
  const draftCapitalFor = (rosterId: number | null): DraftCapitalEstimate | null => {
    if (!draftCapitalData || draftCapitalData.draftComplete || rosterId == null || !isOffseasonPhase(currentPhase)) return null;
    if (draftCapitalData.season !== projectionYear) return null;
    const entry = draftCapitalData.byRoster[String(rosterId)];
    return {
      total: entry?.total ?? 0,
      picks: entry?.picks ?? [],
      source: draftCapitalData.source === "sleeper" ? "sleeper" : "projected",
    };
  };

  // Commissioner: move the league to the next phase (the regular-season window closes on its own).
  const advancePhase = useMutation({
    mutationFn: async (next: LeaguePhaseId) => {
      const res = await fetch(`/api/league/${league?.leagueId}/contract-phase`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPhase: next }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not advance the phase");
      return body;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/league", league?.leagueId, "contract-phase"] });
      queryClient.invalidateQueries({ queryKey: ["/api/league", league?.leagueId, "contracts"] });
    },
    onError: (e: Error) => hubToast({ title: "Can't advance yet", description: e.message, variant: "destructive" }),
  });
  const phaseConfig = phaseState?.phases ?? [];
  const ppgMinGames = phaseState?.ppgMinGames ?? 3;

  const { data: rfaData } = useQuery({
    queryKey: ["/api/league", league?.leagueId, "rfa", currentYear],
    queryFn: async () => {
      const res = await fetch(`/api/league/${league?.leagueId}/rfa?season=${currentYear}`);
      if (!res.ok) throw new Error("RFA");
      return res.json();
    },
    enabled: !!league?.leagueId && leagueRules.rfaEnabled,
  });

  const rfaPlayerIds = useMemo(
    () => new Set<string>((rfaData?.designations || []).map((d: { playerId: string }) => d.playerId)),
    [rfaData],
  );

  const perfByPlayer = useMemo(() => {
    const m: Record<string, RosterPlayer> = {};
    for (const r of allRosters) for (const p of r.players) m[p.id] = p;
    return m;
  }, [allRosters]);

  const deadCapByRoster = useMemo(() => {
    const m: Record<number, number> = {};
    for (const dc of deadCapEntries) {
      try {
        const sal = JSON.parse(dc.deadCapSalaries || "{}");
        m[dc.rosterId] = (m[dc.rosterId] || 0) + (Number(sal[String(currentYear)]) || 0) / 10;
      } catch { /* */ }
    }
    return m;
  }, [deadCapEntries, currentYear]);

  const teamDeadCapCurrent = selectedRosterId != null ? (deadCapByRoster[selectedRosterId] || 0) : 0;
  // Dead cap by team and season ($M).
  const deadCapByRosterYear = useMemo(() => {
    const m: Record<number, Record<number, number>> = {};
    for (const dc of deadCapEntries) {
      try {
        const sal = JSON.parse(dc.deadCapSalaries || "{}");
        const team = (m[dc.rosterId] ??= {});
        for (const [y, v] of Object.entries(sal)) {
          const year = Number(y);
          if (!Number.isNaN(year)) team[year] = (team[year] || 0) + (Number(v) || 0) / 10;
        }
      } catch { /* */ }
    }
    return m;
  }, [deadCapEntries]);
  const teamDeadCapByYear = useMemo(
    () => (selectedRosterId != null ? (deadCapByRosterYear[selectedRosterId] ?? {}) : {}),
    [deadCapByRosterYear, selectedRosterId],
  );

  const { data: roundWinsBadge } = useQuery({
    queryKey: ["/api/league", league?.leagueId, "round-wins-badge", selectedRosterId, currentYear],
    queryFn: async () => {
      const round = currentPhase === "round_2_results" ? 2 : 1;
      const res = await fetch(
        `/api/league/${league?.leagueId}/roster/${selectedRosterId}/round-wins?round=${round}&season=${currentYear}`,
      );
      return res.json();
    },
    enabled: !!league?.leagueId && !!selectedRosterId && (currentPhase === "round_1_results" || currentPhase === "round_2_results"),
  });

  const needsRoundDecision =
    !roundWinsBadge?.confirmed && (roundWinsBadge?.wins?.length ?? 0) > 0;

  const rfaPendingOffer = (rfaData?.offers || []).some(
    (o: { originalRosterId: number; status: string }) =>
      o.originalRosterId === selectedRosterId && o.status === "pending",
  );

  const selectedTeamEntry = allRosters.find(r => r.rosterId === selectedRosterId);
  const rfaWindow = currentPhase === "rfa_match_2" ? 2 : 1;

  const isLoading = rostersLoading;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                <span className="font-semibold uppercase tracking-widest">{league?.name}</span>
                <span>·</span>
                <span>CONTRACTS HUB</span>
                <span>·</span>
                <span>{currentYear} Season</span>
              </div>
              <h1 className="text-2xl font-bold font-heading tracking-tight">
                {selectedTeamEntry?.teamName || "Team Contracts Hub"}
              </h1>
              {selectedTeamEntry && (
                <p className="text-sm text-muted-foreground mt-0.5">
                  {isCommissioner ? "Viewing team finances and roster contracts" : "Your team's finances and roster contracts"}
                </p>
              )}
            </div>
            {isCommissioner && (
            <div className="flex items-center gap-3">
              <div className="text-xs text-muted-foreground">View team</div>
              <Select
                value={selectedRosterId ? String(selectedRosterId) : ""}
                onValueChange={v => setSelectedRosterId(Number(v))}
              >
                <SelectTrigger className="w-48 h-9">
                  <SelectValue placeholder="Select team..." />
                </SelectTrigger>
                <SelectContent>
                  {allRosters.map(r => (
                    <SelectItem key={r.rosterId} value={String(r.rosterId)}>
                      {r.teamName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            )}
          </div>
        </div>
      </div>

      {isCommissioner && <TestModeBar leagueId={league?.leagueId} currentYear={currentYear} currentPhase={currentPhase} />}

      {/* Tabs */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6">
          <SeasonCalendarBar
            currentYear={currentYear}
            currentPhase={currentPhase}
            phases={phaseConfig}
            canAdvance={isCommissioner}
            advancing={advancePhase.isPending}
            onAdvance={next => advancePhase.mutate(next)}
            manualStages={!!phaseState?.manualStages}
          />
        </div>
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
          {league?.leagueId && <ContractMoveAlerts leagueId={league.leagueId} isCommissioner={isCommissioner} myRosterId={myRosterId} />}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-6 h-auto flex-wrap gap-1 bg-muted/50 p-1">
              <TabsTrigger value="overview" className="text-xs sm:text-sm">
                <Building2 className="w-3.5 h-3.5 mr-1.5" />
                Team Overview
              </TabsTrigger>
              <TabsTrigger value="contract-actions" className="relative text-xs sm:text-sm">
                <Gavel className="w-3.5 h-3.5 mr-1.5" />
                Contract Actions
                {(needsRoundDecision || rfaPendingOffer) && (
                  <span className="ml-1 w-2 h-2 rounded-full bg-amber-500 inline-block" />
                )}
              </TabsTrigger>
              <TabsTrigger value="league-cap" className="text-xs sm:text-sm">
                <BarChart2 className="w-3.5 h-3.5 mr-1.5" />
                League Cap
              </TabsTrigger>
              <TabsTrigger value="expiring" className="text-xs sm:text-sm" data-testid="tab-expiring">
                <Clock className="w-3.5 h-3.5 mr-1.5" />
                Expiring Contracts
              </TabsTrigger>
              <TabsTrigger value="roster-management" className="text-xs sm:text-sm">
                <FileText className="w-3.5 h-3.5 mr-1.5" />
                Roster Management
              </TabsTrigger>
            </TabsList>

            <TabsContent value="overview">
              <OverviewTab
                selectedRosterId={selectedRosterId}
                setSelectedRosterId={setSelectedRosterId}
                allRosters={allRosters}
                parsedContracts={parsedContracts}
                deadCapEntries={deadCapEntries}
                currentYear={currentYear}
                playerMap={playerMap}
                onOpenPlayer={openPlayer}
                currentPhase={currentPhase}
                ppgMinGames={ppgMinGames}
                rfaPlayerIds={rfaPlayerIds}
                onGoRosterSalaries={() => setActiveTab("roster-management")}
                pendingExtensions={extensions}
                pendingTags={pendingTags}
              />
            </TabsContent>

            <TabsContent value="contract-actions">
              <ContractActionsBanner currentPhase={currentPhase} phases={phaseConfig} manualStages={!!phaseState?.manualStages} />
              {selectedRosterId != null && league?.leagueId && canActOnSelected && (
                <>
                  <PendingContractActionsPanel
                    leagueId={league.leagueId}
                    userId={user?.userId || ""}
                    rosterId={selectedRosterId}
                    currentYear={currentYear}
                    cap={TOTAL_CAP}
                    extensions={extensions}
                    pendingTags={pendingTags}
                    onRemoveTag={removePendingTag}
                    parsedContracts={parsedContracts}
                    positionOf={positionOf}
                    deadCapEntries={deadCapEntries}
                    projectionYear={projectionYear}
                    windowOpen={windowOpen}
                    draftCapital={draftCapitalFor(selectedRosterId)}
                    className="mb-6"
                  />
                  {windowOpen && <TeamAllowancePanel
                    rosterId={selectedRosterId}
                    currentYear={currentYear}
                    extensions={extensions}
                    parsedContracts={parsedContracts}
                    pendingTagCount={pendingTags.filter(t => t.rosterId === selectedRosterId).length}
                    pendingTagPlayerIds={pendingTags.filter(t => t.rosterId === selectedRosterId).map(t => t.playerId)}
                    className="mb-6"
                  />}
                </>
              )}
              {selectedRosterId == null || !league?.leagueId ? (
                <p className="text-sm text-muted-foreground">Select a team to see its contract actions.</p>
              ) : !canActOnSelected ? (
                <p className="text-sm text-muted-foreground">
                  You can only act on your own team's contracts. Switch the team selector back to your team to continue.
                </p>
              ) : phaseAllowsTab(currentPhase, "free-agency-bid") ? (
                <FreeAgencyBiddingTab
                  leagueId={league.leagueId}
                  rosterId={selectedRosterId}
                  currentYear={currentYear}
                  currentPhase={currentPhase}
                  parsedContracts={parsedContracts}
                  allRosters={allRosters}
                  playerMap={playerMap}
                  perfByPlayer={perfByPlayer}
                  rfaDesignations={rfaData?.designations || []}
                  deadCapByYear={teamDeadCapByYear}
                  draftCapital={draftCapitalFor(selectedRosterId)}
                  onOpenPlayer={openPlayer}
                />
              ) : phaseAllowsTab(currentPhase, "fa-recap") ? (
                <FreeAgencyRecapTab
                  leagueId={league.leagueId}
                  rosterId={selectedRosterId}
                  teamName={selectedTeamEntry?.teamName || `Team ${selectedRosterId}`}
                  currentYear={currentYear}
                  allRosters={allRosters}
                  parsedContracts={parsedContracts}
                  deadCapByRosterYear={deadCapByRosterYear}
                  draftCapital={draftCapitalData}
                  onOpenPlayer={openPlayer}
                />
              ) : phaseAllowsTab(currentPhase, "my-wins") ? (
                <RoundWinsTab
                  leagueId={league.leagueId}
                  rosterId={selectedRosterId}
                  teamName={selectedTeamEntry?.teamName || `Team ${selectedRosterId}`}
                  currentYear={currentYear}
                  round={currentPhase === "round_2_results" ? 2 : 1}
                  parsedContracts={parsedContracts}
                  deadCapByYear={teamDeadCapByYear}
                  allRosters={allRosters}
                  playerMap={playerMap}
                />
              ) : phaseAllowsTab(currentPhase, "rfa-match") ? (
                <RfaMatchTab
                  leagueId={league.leagueId}
                  rosterId={selectedRosterId}
                  currentYear={currentYear}
                  window={rfaWindow}
                  parsedContracts={parsedContracts}
                  deadCapCurrentYear={teamDeadCapCurrent}
                  playerMap={playerMap}
                />
              ) : (
                <FreeAgencyTab
                  allRosters={allRosters}
                  parsedContracts={parsedContracts}
                  playerMap={playerMap}
                  currentYear={currentYear}
                  onOpenPlayer={openPlayer}
                  ownRosterId={windowOpen ? selectedRosterId : null}
                  pendingExtensionKeys={pendingExtensionKeys}
                  pendingTagKeys={pendingTagKeys}
                />
              )}
            </TabsContent>

            <TabsContent value="league-cap">
              {isCommissioner && orphanedContracts.length > 0 && (
                <Card className="mb-4 border-amber-500/40 bg-amber-500/5">
                  <CardContent className="py-3 text-sm">
                    <p className="font-semibold">
                      {orphanedContracts.length} contract{orphanedContracts.length === 1 ? "" : "s"} not counted toward any cap
                    </p>
                    <p className="text-xs text-muted-foreground mb-2">
                      These players have a contract filed under a team they are no longer on in Sleeper (traded or dropped).
                      Trades, drops and pickups from now on are handled automatically (League Settings, Dead cap and limits), and earlier ones this season wait there for approval. Anything older can be fixed with the commissioner contract edit.
                    </p>
                    <details>
                    <summary className="text-xs cursor-pointer text-amber-600 select-none">Show the list</summary>
                    <ul className="text-xs space-y-0.5 mt-2 max-h-64 overflow-y-auto">
                      {orphanedContracts.map(c => {
                        const filedUnder = allRosters.find(r => r.rosterId === c.rosterId)?.teamName ?? `Team ${c.rosterId}`;
                        const nowOn = rawRosters.find(r => (r.players || []).map(String).includes(c.playerId))?.roster_id;
                        const nowOnName = nowOn == null ? "no roster (dropped)" : allRosters.find(r => r.rosterId === nowOn)?.teamName ?? `Team ${nowOn}`;
                        const sal = c.parsedSalaries[currentYear] || 0;
                        return (
                          <li key={`${c.rosterId}-${c.playerId}`}>
                            <span className="font-medium">{(playerMap[c.playerId] as any)?.name ?? c.playerId}</span>
                            {" "}· filed under {filedUnder}, now on {nowOnName}
                            {sal > 0 ? ` · ${formatMoney(sal)} in ${currentYear}` : ""}
                          </li>
                        );
                      })}
                    </ul>
                    </details>
                  </CardContent>
                </Card>
              )}
              <LeagueCapTab
                allRosters={allRosters}
                parsedContracts={parsedContracts}
                deadCapEntries={deadCapEntries}
                currentYear={currentYear}
                onSelectTeam={setCapCardRosterId}
              />
            </TabsContent>

            <TabsContent value="expiring">
              <ExpiringContractsTab
                allRosters={allRosters}
                parsedContracts={parsedContracts}
                playerMap={playerMap}
                currentYear={currentYear}
                myRosterId={myRosterId}
                leagueId={league?.leagueId || ""}
                onOpenPlayer={openPlayer}
              />
            </TabsContent>

            <TabsContent value="roster-management">
              {isCommissioner && league?.leagueId && <SyncRookieContractsCard leagueId={league.leagueId} userId={user?.userId || ""} />}
              {!canActOnSelected && (
                <p className="mb-4 text-sm text-muted-foreground">
                  You are viewing another team. Switch the team selector back to your team to make changes.
                </p>
              )}
              <RosterManagementTab
                selectedRosterId={selectedRosterId}
                setSelectedRosterId={setSelectedRosterId}
                allRosters={allRosters}
                parsedContracts={parsedContracts}
                rawRosters={rawRosters}
                playerMap={playerMap}
                extensions={extensions}
                currentYear={currentYear}
                leagueId={league?.leagueId || ""}
                userId={user?.userId || ""}
                onOpenPlayer={openPlayer}
                windowOpen={windowOpen}
              />
              {isCommissioner && league?.leagueId && selectedRosterId != null && (
                <CommissionerRosterTools
                  leagueId={league.leagueId}
                  userId={user?.userId || ""}
                  rosterId={selectedRosterId}
                  teamName={allRosters.find(r => r.rosterId === selectedRosterId)?.teamName ?? `Team ${selectedRosterId}`}
                  currentYear={currentYear}
                  rosterPlayerIds={(rawRosters.find(r => r.roster_id === selectedRosterId)?.players ?? []).map(String)}
                  contractedPlayerIds={new Set(parsedContracts.filter(c => c.rosterId === selectedRosterId).map(c => c.playerId))}
                  playerMap={playerMap}
                  deadCapEntries={deadCapEntries}
                  contractsByPlayer={Object.fromEntries(parsedContracts.filter(c => c.rosterId === selectedRosterId).map(c => [c.playerId, c.parsedSalaries]))}
                  rosterNames={Object.fromEntries(allRosters.map(r => [r.rosterId, r.teamName]))}
                />
              )}
            </TabsContent>

         </Tabs>
          </>
        )}
      </div>

      <TeamContractsDialog
        rosterId={capCardRosterId}
        allRosters={allRosters}
        parsedContracts={parsedContracts}
        deadCapEntries={deadCapEntries}
        currentYear={currentYear}
        playerMap={playerMap}
        onClose={() => setCapCardRosterId(null)}
        onOpenPlayer={openPlayer}
        onOpenOverview={isCommissioner ? (id => { setSelectedRosterId(id); setActiveTab("overview"); }) : undefined}
      />

      {/* Player Detail Sheet */}
      <PlayerDetailSheet
        target={playerTarget}
        onClose={() => setPlayerTarget(null)}
        allRosters={allRosters.map(r => ({ rosterId: r.rosterId, teamName: r.teamName }))}
        parsedContracts={parsedContracts}
        currentYear={currentYear}
        playerMap={playerMap}
        extensions={extensions}
        pendingTags={pendingTags}
        onQueueTag={addPendingTag}
        canManage={windowOpen && (isCommissioner || (playerTarget?.rosterId != null && playerTarget.rosterId === myRosterId))}
        isCommissioner={isCommissioner}
        deadCapByRosterYear={deadCapByRosterYear}
      />
    </div>
  );
}
