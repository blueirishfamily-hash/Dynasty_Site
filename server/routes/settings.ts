// League settings (key-value).
// Moved out of server/routes.ts unchanged.
import type { Express } from "express";
import { storage } from "../storage";
import {
  dbErrorMessage,
} from "./shared";
import { requireCommissioner } from "../security/guards";

export function registerSettingsRoutes(app: Express): void {
  // IMPORTANT: Specific routes like /settings/dead-cap-enabled MUST be defined BEFORE
  // generic wildcard routes like /settings/:settingKey. Express matches routes in order,
  // so wildcards will catch specific paths if they come first. Do not reorganize these
  // routes without understanding this constraint.
  
  // Get dead cap enabled setting (MUST be before generic /settings/:settingKey route)
  app.get("/api/league/:leagueId/settings/dead-cap-enabled", async (req, res) => {
    try {
      const { leagueId } = req.params;
      // Off until the commissioner turns it on. enabledAt: only drops after this time create dead cap.
      const { getDeadCapSetting } = await import("../deadCap");
      res.json(await getDeadCapSetting(leagueId));
    } catch (error) {
      console.error("Error fetching dead cap enabled setting:", error);
      res.status(500).json({ error: "Failed to fetch dead cap enabled setting", message: dbErrorMessage(error) });
    }
  });

  // Set dead cap enabled setting (commissioner only) (MUST be before generic /settings/:settingKey route)
  app.put("/api/league/:leagueId/settings/dead-cap-enabled", async (req, res) => {
    try {
      const { leagueId } = req.params;
      const { enabled } = req.body;

      if (typeof enabled !== "boolean") {
        return res.status(400).json({ error: "Enabled must be a boolean" });
      }

      if (!(await requireCommissioner(req, res))) return;

      const { setDeadCapEnabled } = await import("../deadCap");
      res.json(await setDeadCapEnabled(leagueId, enabled));
    } catch (error) {
      console.error("Error setting dead cap enabled setting:", error);
      res.status(500).json({ error: "Failed to set dead cap enabled setting" });
    }
  });

  // Manual contract stages: when on, nothing moves the contract stage except the commissioner
  // (no phase dates, no automatic close of the regular season stage after the deadline week).
  app.get("/api/league/:leagueId/settings/contract-stage-manual", async (req, res) => {
    try {
      const { getContractStageManual } = await import("../contractHubRoutes");
      res.json({ manual: await getContractStageManual(req.params.leagueId) });
    } catch (error) {
      console.error("Error fetching contract stage manual setting:", error);
      res.status(500).json({ error: "Failed to fetch contract stage setting", message: dbErrorMessage(error) });
    }
  });

  app.put("/api/league/:leagueId/settings/contract-stage-manual", async (req, res) => {
    try {
      const { manual } = req.body;
      if (typeof manual !== "boolean") {
        return res.status(400).json({ error: "manual must be a boolean" });
      }
      if (!(await requireCommissioner(req, res))) return;
      const { setContractStageManual } = await import("../contractHubRoutes");
      res.json({ manual: await setContractStageManual(req.params.leagueId, manual) });
    } catch (error) {
      console.error("Error setting contract stage manual setting:", error);
      res.status(500).json({ error: "Failed to set contract stage setting" });
    }
  });

  // Get league setting (generic - must come AFTER specific routes like dead-cap-enabled)
  app.get("/api/league/:leagueId/settings/:settingKey", async (req, res) => {
    try {
      const { leagueId, settingKey } = req.params;
      const value = await storage.getLeagueSetting(leagueId, settingKey);
      res.json({ value: value || null });
    } catch (error) {
      console.error("Error fetching league setting:", error);
      res.status(500).json({ error: "Failed to fetch league setting" });
    }
  });

  // Set league setting (commissioner only) (generic - must come AFTER specific routes)
  app.post("/api/league/:leagueId/settings/:settingKey", async (req, res) => {
    try {
      if (!(await requireCommissioner(req, res))) return;
      const { leagueId, settingKey } = req.params;
      const { value } = req.body;
      
      if (typeof value !== "string") {
        return res.status(400).json({ error: "Value must be a string" });
      }
      
      const setting = await storage.setLeagueSetting(leagueId, settingKey, value);
      res.json(setting);
    } catch (error) {
      console.error("Error setting league setting:", error);
      res.status(500).json({ error: "Failed to set league setting" });
    }
  });
}
