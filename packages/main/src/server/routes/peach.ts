import type { ApiContext } from "./context";
import type express from "express";

export function registerPeach(context: ApiContext): void {
  const { app } = context;

  app.get("/api/peach-monitor/status", (_req: express.Request, res: express.Response) => {
    const monitor = context.getPeachGiftMonitor?.() || context.peachGiftMonitor;
    if (!monitor) {
      return res.status(503).json({ success: false, error: "PeachGiftMonitor not initialized" });
    }
    return res.json({ success: true, data: monitor.getStatus() });
  });

  app.post("/api/peach-monitor/poll", async (_req: express.Request, res: express.Response) => {
    const monitor = context.getPeachGiftMonitor?.() || context.peachGiftMonitor;
    if (!monitor) {
      return res.status(503).json({ success: false, error: "PeachGiftMonitor not initialized" });
    }
    try {
      const result = await monitor.pollNow(true);
      return res.json({ success: true, data: result, status: monitor.getStatus() });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "POLL_FAILED" });
    }
  });

  app.post("/api/peach-monitor/test-emit", async (req: express.Request, res: express.Response) => {
    const monitor = context.getPeachGiftMonitor?.() || context.peachGiftMonitor;
    if (!monitor) {
      return res.status(503).json({ success: false, error: "PeachGiftMonitor not initialized" });
    }
    try {
      const userName = req.body?.userName ? String(req.body.userName) : undefined;
      const count = req.body?.count !== undefined ? Number(req.body.count) : undefined;
      const event = await monitor.emitTestPeach({ userName, count });
      return res.json({ success: true, data: event, status: monitor.getStatus() });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err?.message || "TEST_EMIT_FAILED" });
    }
  });
}
