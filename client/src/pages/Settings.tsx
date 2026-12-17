import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useSleeper } from "@/lib/sleeper-context";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { RefreshCw, Check, Bell, User, Database, FileDown, Scissors, SlidersHorizontal } from "lucide-react";
import { buildWeeklyReportPdf, collectAvatarUrls, loadAvatars, loadReportFonts, reportFileName, type PlayoffData } from "@/lib/weeklyReportPdf";
import type { ReportData } from "@shared/weeklyReport";
import { useIsCommissioner } from "@/lib/commissioner";

export default function Settings() {
  const { user, league, clearSession } = useSleeper();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const isCommissioner = useIsCommissioner();

  useEffect(() => {
    if (user && league && !isCommissioner) setLocation("/");
  }, [user, league, isCommissioner, setLocation]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [advanceLeagueId, setAdvanceLeagueId] = useState("");
  // What a rollover would do, from the dry run (nothing is changed by it).
  const [rolloverPreview, setRolloverPreview] = useState<{
    oldSeason: string;
    newSeason: string;
    counts: { contracts: number; deadCap: number; extensions: number; bids: number };
    rulesNote: string;
    notes: string[];
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [reportWeek, setReportWeek] = useState("");

  // Dead cap: off until the commissioner turns it on; only drops after that count.
  const deadCapKey = ["/api/league", league?.leagueId, "settings", "dead-cap-enabled"];
  const { data: deadCapSetting } = useQuery<{ enabled: boolean; enabledAt: number | null }>({
    queryKey: deadCapKey,
    queryFn: async () => {
      const res = await fetch(`/api/league/${league?.leagueId}/settings/dead-cap-enabled`);
      if (!res.ok) throw new Error("Could not load the dead cap setting");
      return res.json();
    },
    enabled: !!league?.leagueId && isCommissioner,
  });
  const [isSavingDeadCap, setIsSavingDeadCap] = useState(false);
  const setDeadCap = async (enabled: boolean) => {
    if (!user?.userId || !league?.leagueId) return;
    setIsSavingDeadCap(true);
    try {
      const res = await fetch(
        `/api/league/${league.leagueId}/settings/dead-cap-enabled?userId=${encodeURIComponent(user.userId)}`,
        { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not change the setting");
      queryClient.setQueryData(deadCapKey, body);
      queryClient.invalidateQueries({ queryKey: ["/api/leagues", league.leagueId, "dead-cap"] });
      queryClient.invalidateQueries({ queryKey: ["/api/league", league.leagueId, "contracts"] });
      toast({
        title: enabled ? "Dead cap is on" : "Dead cap is off",
        description: enabled
          ? "Players dropped in Sleeper from now on leave dead cap on the team that dropped them."
          : "Drops no longer create dead cap. Dead cap already charged stays.",
      });
    } catch (err) {
      toast({ title: "Not saved", description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally {
      setIsSavingDeadCap(false);
    }
  };
  // Manual contract stages: off = dates and the deadline week move the stage; on = only the commissioner does.
  const stageManualKey = ["/api/league", league?.leagueId, "settings", "contract-stage-manual"];
  const { data: stageManualSetting } = useQuery<{ manual: boolean }>({
    queryKey: stageManualKey,
    queryFn: async () => {
      const res = await fetch(`/api/league/${league?.leagueId}/settings/contract-stage-manual`);
      if (!res.ok) throw new Error("Could not load the contract stage setting");
      return res.json();
    },
    enabled: !!league?.leagueId && isCommissioner,
  });
  const [isSavingStageManual, setIsSavingStageManual] = useState(false);
  const setStageManual = async (manual: boolean) => {
    if (!user?.userId || !league?.leagueId) return;
    setIsSavingStageManual(true);
    try {
      const res = await fetch(
        `/api/league/${league.leagueId}/settings/contract-stage-manual?userId=${encodeURIComponent(user.userId)}`,
        { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ manual }) },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Could not change the setting");
      queryClient.setQueryData(stageManualKey, body);
      queryClient.invalidateQueries({ queryKey: ["/api/league", league.leagueId, "contract-phase"] });
      queryClient.invalidateQueries({ queryKey: ["/api/league", league.leagueId, "contracts"] });
      toast({
        title: manual ? "Contract stages are manual" : "Contract stages are automatic",
        description: manual
          ? "The stage only changes when you move it. The end of the regular season will not close the re-sign and extension window."
          : "Phase dates and the deadline week move the stage again.",
      });
    } catch (err) {
      toast({ title: "Not saved", description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally {
      setIsSavingStageManual(false);
    }
  };
  const [isExportingReport, setIsExportingReport] = useState(false);

  const exportWeeklyReport = async () => {
    if (!user?.userId || !league?.leagueId) return;
    setIsExportingReport(true);
    try {
      const weekParam = reportWeek.trim() ? `&week=${encodeURIComponent(reportWeek.trim())}` : "";
      const res = await fetch(
        `/api/sleeper/league/${league.leagueId}/weekly-report?userId=${encodeURIComponent(user.userId)}${weekParam}`,
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Could not build the report");
      }
      const report: ReportData = await res.json();
      const playoffRes = await fetch(`/api/sleeper/league/${league.leagueId}/playoff-predictions`);
      const playoff: PlayoffData | null = playoffRes.ok ? await playoffRes.json() : null;
      const [avatars, fonts] = await Promise.all([loadAvatars(collectAvatarUrls(report, playoff)), loadReportFonts(!!report.playoff)]);
      buildWeeklyReportPdf(report, playoff, avatars, fonts).save(reportFileName(report));
      toast({ title: "Report downloaded", description: `Week ${report.week} report saved as PDF.` });
    } catch (err) {
      toast({
        title: "Export failed",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsExportingReport(false);
    }
  };
  const [manualLeagueId, setManualLeagueId] = useState("");
  const [unmatchedRosters, setUnmatchedRosters] = useState<Array<{ oldRosterId: number; ownerId: string | null }>>([]);
  const [manualMappings, setManualMappings] = useState<Record<number, number>>({});
  const [notifications, setNotifications] = useState({
    trades: true,
    waivers: true,
    lineupReminder: false,
    weeklyRecap: true,
  });

  const { data: availableLeagues } = useQuery({
    queryKey: ["/api/league/list"],
    queryFn: async () => {
      const res = await fetch("/api/league/list");
      if (!res.ok) throw new Error("Failed to fetch league list");
      return res.json();
    },
  });

  const { data: activeLeague } = useQuery({
    queryKey: ["/api/league/active"],
    queryFn: async () => {
      const res = await fetch("/api/league/active");
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error("Failed to fetch active league");
      }
      return res.json();
    },
  });

  const { data: sleeperLeagues } = useQuery({
    queryKey: ["/api/sleeper/user", user?.userId, "leagues", league?.season],
    queryFn: async () => {
      const season = league?.season || new Date().getFullYear().toString();
      const res = await fetch(`/api/sleeper/user/${user?.userId}/leagues?season=${season}`);
      if (!res.ok) throw new Error("Failed to fetch Sleeper leagues");
      return res.json();
    },
    enabled: !!user?.userId && (!availableLeagues || availableLeagues.length === 0),
  });

  const handleRefreshData = async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setIsRefreshing(false);
    toast({
      title: "Data refreshed",
      description: "All league data has been synced from Sleeper.",
    });
  };

  const handleDisconnect = () => {
    clearSession();
    toast({
      title: "Disconnected",
      description: "Your Sleeper account has been disconnected.",
    });
  };

  const handleLeagueChange = async (leagueId: string) => {
    if (!leagueId) return;
    const res = await fetch("/api/league/set-active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leagueId }),
    });
    if (!res.ok) {
      toast({
        title: "Failed to switch league",
        description: "Could not set active league. Please try again.",
      });
      return;
    }
    await queryClient.invalidateQueries();
    toast({
      title: "League updated",
      description: "Active league has been updated. Reloading...",
    });
    window.location.reload();
  };

  const knownLeagueOptions = useMemo(() => ([
    { leagueId: "918240874625257472", season: "2023" },
    { leagueId: "1048746932522405888", season: "2024" },
    { leagueId: "1194798912048705536", season: "2025" },
  ]), []);

  const mostRecentKnownLeagueId = useMemo(() => {
    const sorted = [...knownLeagueOptions].sort((a, b) => {
      const seasonA = parseInt(a.season) || 0;
      const seasonB = parseInt(b.season) || 0;
      return seasonB - seasonA;
    });
    return sorted[0]?.leagueId || "";
  }, [knownLeagueOptions]);

  const normalizedSleeperLeagues = useMemo(() => {
    return (sleeperLeagues || [])
      .map((l: any) => ({
        leagueId: l.league_id || l.leagueId,
        season: l.season,
        name: l.name,
      }))
      .filter((l: any) => !!l.leagueId);
  }, [sleeperLeagues]);

  const leagueOptions = useMemo(() => {
    const baseOptions = (availableLeagues && availableLeagues.length > 0)
      ? availableLeagues
      : normalizedSleeperLeagues;

    const merged: Array<{ leagueId: string; season?: string; name?: string }> = [];
    const seen = new Set<string>();

    const pushUnique = (item: { leagueId: string; season?: string; name?: string }) => {
      if (!item.leagueId || seen.has(item.leagueId)) return;
      seen.add(item.leagueId);
      merged.push(item);
    };

    knownLeagueOptions.forEach(pushUnique);
    baseOptions.forEach(pushUnique);

    if (activeLeague?.leagueId) {
      pushUnique({ leagueId: activeLeague.leagueId, season: activeLeague.season });
    }

    const activeFromList = (availableLeagues || []).find((l: any) => l.isActive === 1 || l.isActive === "1");
    if (activeFromList?.leagueId) {
      pushUnique({ leagueId: activeFromList.leagueId, season: activeFromList.season });
    }

    if (league?.leagueId) {
      pushUnique({ leagueId: league.leagueId, season: league.season, name: league.name });
    }

    return merged;
  }, [
    availableLeagues,
    normalizedSleeperLeagues,
    knownLeagueOptions,
    activeLeague?.leagueId,
    activeLeague?.season,
    league?.leagueId,
    league?.season,
    league?.name,
  ]);

  const activeLeagueIdFromList = useMemo(() => {
    const active = (availableLeagues || []).find((l: any) => l.isActive === 1 || l.isActive === "1");
    return active?.leagueId || "";
  }, [availableLeagues]);

  const selectedLeagueId = activeLeagueIdFromList || activeLeague?.leagueId || league?.leagueId || mostRecentKnownLeagueId;

  useEffect(() => {
    if (selectedLeagueId) {
      setManualLeagueId(selectedLeagueId);
    }
  }, [selectedLeagueId]);

  if (user && league && !isCommissioner) return null;

  const manualMappingList = () =>
    Object.entries(manualMappings)
      .filter(([, newRosterId]) => !!newRosterId)
      .map(([oldRosterId, newRosterId]) => ({ oldRosterId: parseInt(oldRosterId, 10), newRosterId }));

  // Dry run: runs every check and reports what would move, without changing anything.
  const handleCheckRollover = async () => {
    if (!advanceLeagueId.trim()) {
      toast({ title: "Missing information", description: "Please enter the new league ID.", variant: "destructive" });
      return;
    }
    setIsChecking(true);
    setRolloverPreview(null);
    try {
      const res = await fetch("/api/league/advance-year/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newLeagueId: advanceLeagueId.trim(), manualMappings: manualMappingList() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data?.unmatched) setUnmatchedRosters(data.unmatched);
        toast({ title: "Not ready to advance", description: data?.error || "The check failed.", variant: "destructive" });
        return;
      }
      setUnmatchedRosters([]);
      setRolloverPreview(data.plan);
    } catch (err: any) {
      toast({ title: "Check failed", description: err?.message || "A network error occurred.", variant: "destructive" });
    } finally {
      setIsChecking(false);
    }
  };

  const handleAdvanceLeagueYear = async () => {
    if (!advanceLeagueId.trim() || !user?.userId) {
      toast({
        title: "Missing information",
        description: !advanceLeagueId.trim() ? "Please enter the new league ID." : "You must be logged in.",
        variant: "destructive",
      });
      return;
    }

    setIsAdvancing(true);
    try {
      const manualMappingArray = Object.entries(manualMappings)
        .filter(([, newRosterId]) => !!newRosterId)
        .map(([oldRosterId, newRosterId]) => ({
          oldRosterId: parseInt(oldRosterId, 10),
          newRosterId,
        }));

      const res = await fetch("/api/league/advance-year", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newLeagueId: advanceLeagueId.trim(),
          userId: user.userId,
          manualMappings: manualMappingArray,
        }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        if (error?.unmatched) {
          setUnmatchedRosters(error.unmatched);
          toast({
            title: "Roster mapping required",
            description: "Please map all unmatched rosters before continuing.",
          });
          return;
        }
        toast({
          title: "Advance failed",
          description: error?.details ? `${error.error}: ${error.details}` : (error?.error || "Failed to advance league year."),
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "League advanced",
        description: "League year advanced successfully. Reloading...",
      });
      window.location.reload();
    } catch (err: any) {
      toast({
        title: "Advance failed",
        description: err?.message || "A network error occurred. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsAdvancing(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="font-heading text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Manage your account and preferences</p>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <User className="w-5 h-5 text-muted-foreground" />
              <CardTitle className="font-heading text-lg">Account</CardTitle>
            </div>
            <CardDescription>Your Sleeper account connection details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="username">Sleeper Username</Label>
                <Input
                  id="username"
                  value={user?.username || "Not connected"}
                  readOnly
                  className="bg-muted"
                  data-testid="input-username"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="leagueId">League</Label>
                <Input
                  id="leagueId"
                  value={league?.name || "No league selected"}
                  readOnly
                  className="bg-muted"
                  data-testid="input-league-id"
                />
              </div>
            </div>
            {user && league && (
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">
                  <Check className="w-3 h-3 mr-1" />
                  Connected
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {league.totalRosters} teams | {league.season} season
                </span>
              </div>
            )}

            {leagueOptions && Array.isArray(leagueOptions) && leagueOptions.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="activeLeague">Active League</Label>
                <Select
                  value={selectedLeagueId}
                  onValueChange={handleLeagueChange}
                >
                  <SelectTrigger id="activeLeague" data-testid="select-active-league">
                    <SelectValue placeholder="Select league" />
                  </SelectTrigger>
                  <SelectContent>
                    {leagueOptions.map((l: any) => (
                      <SelectItem key={l.leagueId} value={l.leagueId}>
                        {l.leagueId} {l.season ? `(${l.season})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!availableLeagues?.length && (
                  <p className="text-xs text-muted-foreground">
                    No active leagues saved yet. Select a Sleeper league to set the initial active league.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="manualLeagueId">Set Active League ID</Label>
              <div className="flex gap-2">
                <Input
                  id="manualLeagueId"
                  value={manualLeagueId}
                  onChange={(e) => setManualLeagueId(e.target.value)}
                  placeholder="Enter Sleeper league ID"
                />
                <Button
                  onClick={() => {
                    if (!manualLeagueId.trim()) return;
                    handleLeagueChange(manualLeagueId.trim());
                  }}
                >
                  Set Active
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {isCommissioner && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-muted-foreground" />
                <CardTitle className="font-heading text-lg">League Year Advancement</CardTitle>
              </div>
              <CardDescription>Advance league year and migrate contracts</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="advance-league-id">New Sleeper League ID</Label>
                <Input
                  id="advance-league-id"
                  value={advanceLeagueId}
                  onChange={(e) => { setAdvanceLeagueId(e.target.value); setRolloverPreview(null); }}
                  placeholder="Enter new league ID"
                  data-testid="input-advance-league-id"
                />
              </div>
              {unmatchedRosters.length > 0 && (
                <div className="space-y-2">
                  <Label>Unmatched Rosters</Label>
                  {unmatchedRosters.map((roster) => (
                    <div key={roster.oldRosterId} className="flex items-center gap-2">
                      <span className="text-sm text-muted-foreground">
                        Old roster {roster.oldRosterId} {roster.ownerId ? `(${roster.ownerId})` : ""}
                      </span>
                      <Input
                        className="w-32"
                        placeholder="New roster ID"
                        value={manualMappings[roster.oldRosterId] || ""}
                        onChange={(e) =>
                          setManualMappings((prev) => ({
                            ...prev,
                            [roster.oldRosterId]: parseInt(e.target.value, 10) || 0,
                          }))
                        }
                        data-testid={`input-roster-map-${roster.oldRosterId}`}
                      />
                    </div>
                  ))}
                </div>
              )}
              {rolloverPreview && (
                <div className="space-y-1 rounded-md border p-3 text-sm" data-testid="rollover-preview">
                  <p className="font-medium">
                    {rolloverPreview.oldSeason} to {rolloverPreview.newSeason}: all checks passed. Nothing has been changed yet.
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                    <li>
                      {rolloverPreview.counts.contracts} contracts, {rolloverPreview.counts.deadCap} dead cap entries and{" "}
                      {rolloverPreview.counts.extensions} extensions are copied to the new teams.
                    </li>
                    <li>{rolloverPreview.counts.bids} free agency bids are cleared.</li>
                    <li>{rolloverPreview.rulesNote}</li>
                    {rolloverPreview.notes.map((n) => <li key={n}>{n}</li>)}
                  </ul>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                The new league must be this league's renewed season in Sleeper. If it stops partway, nothing switches and you can run it again to resume.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={handleCheckRollover} disabled={isChecking || isAdvancing} data-testid="button-check-rollover">
                  {isChecking ? "Checking..." : "Check first"}
                </Button>
                <Button onClick={handleAdvanceLeagueYear} disabled={isAdvancing} data-testid="button-advance-league-year">
                  <RefreshCw className={`w-4 h-4 mr-2 ${isAdvancing ? "animate-spin" : "hidden"}`} />
                  {isAdvancing ? "Advancing..." : "Advance League Year"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {isCommissioner && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-muted-foreground" />
                <CardTitle className="font-heading text-lg">Contract Stages</CardTitle>
              </div>
              <CardDescription>
                Choose whether the contract stage moves on its own or only when you move it.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="contract-stage-manual">Move contract stages manually</Label>
                  <p className="text-sm text-muted-foreground">
                    {stageManualSetting?.manual
                      ? "On. Nothing moves the stage except you."
                      : "Off. Phase dates and the end of the deadline week move the stage."}
                  </p>
                </div>
                <Switch
                  id="contract-stage-manual"
                  checked={!!stageManualSetting?.manual}
                  disabled={!stageManualSetting || isSavingStageManual}
                  onCheckedChange={setStageManual}
                  data-testid="switch-contract-stage-manual"
                />
              </div>
              <div className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground space-y-1">
                <p>When on, the end of the regular season does not close the re-sign and extension window (tags, extensions and trades). It stays open until you move the stage to Deadline Passed or the next stage in the Contracts Hub.</p>
                <p>Phase dates are ignored while this is on. Moving stages in the Contracts Hub works as usual.</p>
              </div>
            </CardContent>
          </Card>
        )}

        {isCommissioner && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Scissors className="w-5 h-5 text-muted-foreground" />
                <CardTitle className="font-heading text-lg">Dead Cap</CardTitle>
              </div>
              <CardDescription>
                When a player under contract is dropped in Sleeper, part of his salary stays on the team's cap.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="dead-cap-enabled">Charge dead cap for dropped players</Label>
                  <p className="text-sm text-muted-foreground">
                    {deadCapSetting?.enabled
                      ? `On since ${deadCapSetting.enabledAt ? new Date(deadCapSetting.enabledAt).toLocaleString() : "now"}. Only drops after that count.`
                      : "Off. Turning it on is not retroactive: only players dropped after that moment count."}
                  </p>
                </div>
                <Switch
                  id="dead-cap-enabled"
                  checked={!!deadCapSetting?.enabled}
                  disabled={!deadCapSetting || isSavingDeadCap}
                  onCheckedChange={setDeadCap}
                  data-testid="switch-dead-cap"
                />
              </div>
              <div className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground space-y-1">
                <p>Dropped during the regular season: the contract ends. This season's salary is 100% dead cap; each later season is dead by the contract years left from that season on (2 left 25%, 3 left 50%, 4 left 75%, 5 left 100%, the final year 0%).</p>
                <p>Dropped in the offseason: the contract ends with no dead cap. Trades never create dead cap.</p>
                <p>Dead cap shows in red on the Contracts Hub cap bars.</p>
              </div>
            </CardContent>
          </Card>
        )}

        {isCommissioner && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileDown className="w-5 h-5 text-muted-foreground" />
                <CardTitle className="font-heading text-lg">Weekly Report</CardTitle>
              </div>
              <CardDescription>
                Download the league report as a PDF. Results cover the previous week; matchups and projections cover the current week.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="report-week">Report week (optional)</Label>
                <Input
                  id="report-week"
                  type="number"
                  min={2}
                  max={18}
                  placeholder="Current week"
                  value={reportWeek}
                  onChange={e => setReportWeek(e.target.value)}
                  className="max-w-[180px]"
                />
              </div>
              <Button onClick={exportWeeklyReport} disabled={isExportingReport}>
                {isExportingReport ? "Building report..." : "Download PDF"}
              </Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-muted-foreground" />
              <CardTitle className="font-heading text-lg">Data Sync</CardTitle>
            </div>
            <CardDescription>Refresh your league data from Sleeper</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Auto-refresh</p>
                <p className="text-sm text-muted-foreground">Automatically sync data when you navigate</p>
              </div>
              <Switch defaultChecked data-testid="switch-auto-refresh" />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Cache duration</p>
                <p className="text-sm text-muted-foreground">How long to cache API responses</p>
              </div>
              <Select defaultValue="5">
                <SelectTrigger className="w-32" data-testid="select-refresh-frequency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 minute</SelectItem>
                  <SelectItem value="5">5 minutes</SelectItem>
                  <SelectItem value="15">15 minutes</SelectItem>
                  <SelectItem value="30">30 minutes</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Separator />
            <Button
              onClick={handleRefreshData}
              disabled={isRefreshing || !league}
              data-testid="button-refresh-data"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
              {isRefreshing ? "Refreshing..." : "Refresh Now"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-muted-foreground" />
              <CardTitle className="font-heading text-lg">Notifications</CardTitle>
            </div>
            <CardDescription>Manage when you receive alerts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Trade alerts</p>
                <p className="text-sm text-muted-foreground">Get notified when trades are made in your league</p>
              </div>
              <Switch
                checked={notifications.trades}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, trades: checked })
                }
                data-testid="switch-trade-alerts"
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Waiver claims</p>
                <p className="text-sm text-muted-foreground">Get notified about waiver wire activity</p>
              </div>
              <Switch
                checked={notifications.waivers}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, waivers: checked })
                }
                data-testid="switch-waiver-alerts"
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Lineup reminder</p>
                <p className="text-sm text-muted-foreground">Remind me to set my lineup before games</p>
              </div>
              <Switch
                checked={notifications.lineupReminder}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, lineupReminder: checked })
                }
                data-testid="switch-lineup-reminder"
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Weekly recap</p>
                <p className="text-sm text-muted-foreground">Receive a summary of the week's activity</p>
              </div>
              <Switch
                checked={notifications.weeklyRecap}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, weeklyRecap: checked })
                }
                data-testid="switch-weekly-recap"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-lg text-destructive">Danger Zone</CardTitle>
            <CardDescription>Irreversible actions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">Disconnect Sleeper</p>
                <p className="text-sm text-muted-foreground">Remove your Sleeper account connection</p>
              </div>
              <Button 
                variant="destructive" 
                size="sm" 
                onClick={handleDisconnect}
                disabled={!user}
                data-testid="button-disconnect"
              >
                Disconnect
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
