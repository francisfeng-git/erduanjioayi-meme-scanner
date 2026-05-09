import * as fs from "fs";
import * as path from "path";
import type { Snapshot } from "./types.js";

const HISTORY_DIR =
  process.env.SCAN_HISTORY_DIR ||
  path.join(process.env.HOME || "~", ".config", "gmgn", "scan-history");

function getPath(chain: string, address: string): string {
  return path.join(HISTORY_DIR, chain, `${address}.json`);
}

export function loadSnapshots(
  chain: string,
  address: string
): Snapshot[] {
  const p = getPath(chain, address);
  if (!fs.existsSync(p)) return [];
  const data = JSON.parse(fs.readFileSync(p, "utf-8"));
  return data.snapshots ?? [];
}

export function saveSnapshot(
  chain: string,
  address: string,
  symbol: string,
  snap: Snapshot
): void {
  const p = getPath(chain, address);
  const dir = path.dirname(p);
  fs.mkdirSync(dir, { recursive: true });

  const existing = fs.existsSync(p)
    ? JSON.parse(fs.readFileSync(p, "utf-8"))
    : { address, symbol, snapshots: [] };

  existing.snapshots.push(snap);

  // Keep last 1008 snapshots (7 days at 10min intervals)
  if (existing.snapshots.length > 1008) {
    existing.snapshots = existing.snapshots.slice(-1008);
  }

  fs.writeFileSync(p, JSON.stringify(existing, null, 2));
}

export function getHolderCount7dAgo(
  chain: string,
  address: string
): number | null {
  const snapshots = loadSnapshots(chain, address);
  if (snapshots.length === 0) return null;

  const now = Date.now() / 1000;
  const target = now - 7 * 86400;

  // Find closest snapshot to 7 days ago
  let closest: Snapshot | null = null;
  let minDiff = Infinity;
  for (const s of snapshots) {
    const diff = Math.abs(s.timestamp - target);
    if (diff < minDiff) {
      minDiff = diff;
      closest = s;
    }
  }

  // Only use if within 24h of target
  if (closest && minDiff < 86400) return closest.holder_count;
  return null;
}

export function getRenamed7dAgo(
  chain: string,
  address: string
): number | null {
  const snapshots = loadSnapshots(chain, address);
  if (snapshots.length === 0) return null;

  const now = Date.now() / 1000;
  const target = now - 7 * 86400;

  let closest: Snapshot | null = null;
  let minDiff = Infinity;
  for (const s of snapshots) {
    const diff = Math.abs(s.timestamp - target);
    if (diff < minDiff) {
      minDiff = diff;
      closest = s;
    }
  }

  if (closest && minDiff < 86400) return closest.renowned_count;
  return null;
}
